/**
 * The oblast's regional buses at lad's stops: timetable only, no live times.
 *
 * scripts/regionalTimetable.ts cuts the regional GTFS feed down to the calls at
 * matched stops (data/regionalStops.json) while the image is built. That step
 * may fail without failing the build, so the file can be missing.
 */
import { existsSync, readFileSync } from "node:fs";
import rawMatches from "../data/regionalStops.json" with { type: "json" };

export const REGIONAL_TIMETABLE_PATH = "./database/regionalTimetable.json";

/** A regional stop at a lad stop, as scripts/regionalStops.ts matches them. */
export interface StopMatch {
  stop_id: string;
  stop_name: string;
  code: number;
  name: string;
  meters: number;
  /** "pole": the bus stops at this pole. "station": it leaves from a bus station nearby. */
  kind: "pole" | "station";
  /** Only these shapes (trips.txt shape_id) use this pole; absent when all do. */
  shapes?: string[];
}

interface Service {
  /** Monday first, "1" where it runs. */
  days: string;
  from: string;
  to: string;
  added: string[];
  removed: string[];
}

interface Call {
  /** HH:MM, past 24:00 for a run over midnight. */
  time: string;
  trip: string;
  route: string;
  service: string;
  shape: string;
  headsign: string;
}

export interface RegionalTimetable {
  routes: Record<string, { number: string; name: string; carrier: string }>;
  services: Record<string, Service>;
  /** By regional stop_id. */
  calls: Record<string, Call[]>;
}

export interface RegionalDeparture {
  time: string;
  route: string;
  route_id: string;
  route_name: string;
  headsign: string;
  carrier: string;
  trip_id: string;
  boarding: { kind: StopMatch["kind"]; name: string; meters: number };
}

type Row = Record<string, string>;

const isoDate = (date: string): string => date.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");

/** The feed prints its own stop code after a name, "Радехів АС (02801)"; it is on no sign. */
const withoutCode = (name: string): string => name.replace(/\s*\(\d+\)\s*$/, "");

export function buildRegionalTimetable(feed: Record<string, Row[]>, matches: StopMatch[]): RegionalTimetable {
  const carriers = new Map(feed["agency.txt"].map((a) => [a.agency_id, a.agency_name]));
  const trips = new Map(feed["trips.txt"].map((t) => [t.trip_id, t]));
  const last = new Map<string, number>();
  for (const s of feed["stop_times.txt"]) last.set(s.trip_id, Math.max(last.get(s.trip_id) ?? 0, Number(s.stop_sequence)));

  const calls: RegionalTimetable["calls"] = Object.fromEntries(matches.map((m) => [m.stop_id, []]));
  for (const s of feed["stop_times.txt"]) {
    const t = trips.get(s.trip_id);
    // A bus that ends its run here cannot be boarded.
    if (!t || !calls[s.stop_id] || Number(s.stop_sequence) === last.get(s.trip_id)) continue;
    calls[s.stop_id].push({
      time: s.departure_time.padStart(8, "0").slice(0, 5),
      trip: t.trip_id,
      route: t.route_id,
      service: t.service_id,
      shape: t.shape_id,
      headsign: withoutCode(t.trip_headsign),
    });
  }

  const services: RegionalTimetable["services"] = {};
  for (const c of feed["calendar.txt"]) {
    const days = [c.monday, c.tuesday, c.wednesday, c.thursday, c.friday, c.saturday, c.sunday].join("");
    services[c.service_id] = { days, from: isoDate(c.start_date), to: isoDate(c.end_date), added: [], removed: [] };
  }
  for (const d of feed["calendar_dates.txt"]) {
    services[d.service_id] ??= { days: "0000000", from: "", to: "", added: [], removed: [] };
    services[d.service_id][d.exception_type === "1" ? "added" : "removed"].push(isoDate(d.date));
  }

  const routes = Object.fromEntries(
    feed["routes.txt"].map((r) => [
      r.route_id,
      { number: r.route_short_name, name: r.route_long_name, carrier: carriers.get(r.agency_id) ?? "" },
    ]),
  );
  return { routes, services, calls };
}

function runsOn(s: Service | undefined, date: string): boolean {
  if (!s || s.removed.includes(date)) return false;
  if (s.added.includes(date)) return true;
  const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  return s.from <= date && date <= s.to && s.days[weekday] === "1";
}

const dayBefore = (date: string): string => new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

const TIMETABLE: RegionalTimetable | null = existsSync(REGIONAL_TIMETABLE_PATH)
  ? JSON.parse(readFileSync(REGIONAL_TIMETABLE_PATH, "utf8"))
  : null;

/** The number on a regional bus by its route_id; undefined for an unknown route or without a timetable. */
export function regionalRouteNumber(routeId: string, timetable: RegionalTimetable | null = TIMETABLE): string | undefined {
  return timetable?.routes[routeId]?.number;
}

/**
 * The regional buses to board at a lad stop on a date (Lviv calendar day), in
 * time order; null when there is no timetable to answer from.
 */
export function regionalDepartures(
  code: number,
  date: string,
  timetable: RegionalTimetable | null = TIMETABLE,
  matches: StopMatch[] = rawMatches as StopMatch[],
): RegionalDeparture[] | null {
  if (!timetable) return null;
  const yesterday = dayBefore(date);
  // Poles first: a bus that leaves the station and then calls at this very
  // pole is listed once, at the pole.
  const here = matches.filter((m) => m.code === code).sort((a, b) => a.kind.localeCompare(b.kind) || a.meters - b.meters);
  const trips = new Set<string>();
  const runs = new Set<string>();
  const departures: RegionalDeparture[] = [];
  for (const m of here) {
    for (const c of timetable.calls[m.stop_id] ?? []) {
      if (m.shapes && !m.shapes.includes(c.shape)) continue;
      const hour = Number(c.time.slice(0, 2));
      if (!runsOn(timetable.services[c.service], hour < 24 ? date : yesterday)) continue;
      const time = `${String(hour % 24).padStart(2, "0")}${c.time.slice(2)}`;
      // The feed lists some runs twice under different trip ids.
      const run = `${c.route} ${time} ${c.headsign}`;
      if (trips.has(c.trip) || runs.has(run)) continue;
      trips.add(c.trip);
      runs.add(run);
      const route = timetable.routes[c.route];
      departures.push({
        time,
        route: route.number,
        route_id: c.route,
        route_name: route.name,
        headsign: c.headsign,
        carrier: route.carrier,
        trip_id: c.trip,
        boarding: { kind: m.kind, name: withoutCode(m.stop_name), meters: m.meters },
      });
    }
  }
  return departures.sort((a, b) => a.time.localeCompare(b.time));
}
