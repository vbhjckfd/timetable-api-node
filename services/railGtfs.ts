/**
 * «Міська електричка» as a GTFS static feed: the same timetable as /rail, for
 * trip planners (OpenTripPlanner, MOTIS, Transitous) to combine with the city
 * feed. Each train is its city part only: data/rail.json keeps its calls at
 * stations inside Lviv, not its whole run.
 *
 * Trains with a single stop in the city are left out: no ride within it.
 * One trip and one service per train, so an announced cancellation removes
 * that train's days and nothing else.
 */
import { crc32, deflateRawSync } from "node:zlib";
import { type RailData, type RailOverride, runsOn, sameTrain } from "./railService.ts";

const csv = (header: string[], records: (string | number)[][]): string =>
  [header, ...records]
    .map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v))).join(","))
    .join("\n") + "\n";

const gtfsDate = (date: string) => date.replaceAll("-", "");

const addDays = (date: string, n: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** 2026-12-14 is a Monday: the week from it gives calendar.txt's flags, Monday first. */
const weekFlags = (days: string) => Array.from({ length: 7 }, (_, i) => (runsOn(days, addDays("2026-12-14", i)) ? 1 : 0));

const headsign = (route: string) => route.split(/\s+[–-]\s+/).at(-1)!;

type Stop = { station: number; arrival: string | null; departure: string | null };

/** Clock times along a trip, counted past 24:00 once it runs over midnight. */
function stopTimes(tripId: string, stops: Stop[]): (string | number)[][] {
  let offset = 0;
  let last = -1;
  const at = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    let minutes = h * 60 + m + offset;
    if (minutes < last) {
      offset += 24 * 60;
      minutes += 24 * 60;
    }
    last = minutes;
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00`;
  };
  return stops.map((s, i) => {
    const arrival = at((s.arrival ?? s.departure)!);
    const departure = at((s.departure ?? s.arrival)!);
    return [tripId, arrival, departure, s.station, i + 1];
  });
}

/** The feed's files by name, as text. */
export function buildRailGtfs(data: RailData, overrides: RailOverride[]): Record<string, string> {
  const routes = new Map<string, string>();
  const routeId = (route: string) => {
    if (!routes.has(route)) routes.set(route, `r${routes.size + 1}`);
    return routes.get(route)!;
  };
  const trips: (string | number)[][] = [];
  const times: (string | number)[][] = [];
  const calendar: (string | number)[][] = [];
  const removed: (string | number)[][] = [];
  const cancellations = overrides.filter((o) => o.kind === "cancelled");

  for (const t of data.trains) {
    const flags = weekFlags(t.days);
    // «за вказівкою» runs only on order; one city stop is no ride inside the city.
    if (!flags.some(Boolean) || t.stops.length < 2) continue;
    const id = `t${t.id}`;
    trips.push([routeId(t.route), id, id, t.number, headsign(t.route)]);
    times.push(...stopTimes(id, t.stops));
    calendar.push([id, ...flags, gtfsDate(t.from), gtfsDate(t.to)]);
    for (const c of cancellations) {
      if (!c.trains.some((n) => sameTrain(t.number, n))) continue;
      const end = c.until && c.until < t.to ? c.until : t.to;
      for (let d = c.since > t.from ? c.since : t.from; d <= end; d = addDays(d, 1)) {
        if (runsOn(t.days, d)) removed.push([id, gtfsDate(d), 2]);
      }
    }
  }

  const lastDate = data.trains.reduce((max, t) => (t.to > max ? t.to : max), "");
  for (const o of overrides) {
    if (o.kind !== "added" || !o.train || o.train.stops.length < 2) continue;
    trips.push([routeId(o.train.route), o.id, o.id, o.train.number, headsign(o.train.route)]);
    times.push(...stopTimes(o.id, o.train.stops));
    calendar.push([o.id, ...weekFlags(o.train.days), gtfsDate(o.since), gtfsDate(o.until ?? lastDate)]);
  }

  const dates = calendar.flatMap((c) => [c[8], c[9]]).map(String).sort();
  return {
    "agency.txt": csv(
      ["agency_id", "agency_name", "agency_url", "agency_timezone", "agency_lang"],
      [["lz", "Львівська залізниця", "https://swrailway.gov.ua", "Europe/Kyiv", "uk"]],
    ),
    "stops.txt": csv(
      ["stop_id", "stop_name", "stop_lat", "stop_lon"],
      data.stations.map((s) => [s.id, s.name, s.lat, s.lng]),
    ),
    "routes.txt": csv(
      ["route_id", "agency_id", "route_short_name", "route_long_name", "route_type"],
      [...routes].map(([name, id]) => [id, "lz", "", name, 2]),
    ),
    "trips.txt": csv(["route_id", "service_id", "trip_id", "trip_short_name", "trip_headsign"], trips),
    "stop_times.txt": csv(["trip_id", "arrival_time", "departure_time", "stop_id", "stop_sequence"], times),
    "calendar.txt": csv(
      ["service_id", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "start_date", "end_date"],
      calendar,
    ),
    "calendar_dates.txt": csv(["service_id", "date", "exception_type"], removed),
    "feed_info.txt": csv(
      ["feed_publisher_name", "feed_publisher_url", "feed_lang", "feed_start_date", "feed_end_date", "feed_version"],
      [["lad.lviv.ua", "https://lad.lviv.ua", "uk", dates[0] ?? "", dates.at(-1) ?? "", data.generated_at]],
    ),
  };
}

/** A plain deflate zip of text files: all a GTFS feed needs, no dependency. */
export function zipFiles(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text, "utf8");
    const packed = deflateRawSync(raw);
    const fileName = Buffer.from(name, "utf8");
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(fileName.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(fileName.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, fileName, packed);
    centrals.push(central, fileName);
    offset += local.length + fileName.length + packed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
