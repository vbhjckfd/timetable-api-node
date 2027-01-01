/**
 * Matches the stops of the regional bus feed (gtfs/loda, the oblast's buses)
 * to lad's own stops, into data/regionalStops.json, so a stop's board can show
 * both networks.
 *
 * The feeds share nothing but the ground: stop ids never meet, and the same
 * stop code names unrelated stops kilometres apart. Nor is the nearest pole
 * enough, as regional stops are often placed across the street from their own:
 * a pole counts only if city routes leave it the way the regional bus is going.
 *
 * Run by hand (`npm run regional:stops`) and review the diff. Needs `unzip`.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LatLng } from "../types/domain.ts";
import { distanceMeters } from "../utils/appHelpers.ts";

const POLE_MAX_M = 120;
const KERB_MAX_M = 30;
const STATION_MAX_M = 200;
const MAX_TURN_DEG = 60;
/** A direction fewer of a pole's trips take is a line turning round there, not what the pole is for. */
const MIN_HEADING_SHARE = 0.2;
/** A shape further than this from a stop does not describe the way past it. */
const SHAPE_MAX_M = 80;

export interface CityPole {
  code: number;
  name: string;
  lat: number;
  lng: number;
  /** Directions, in degrees from north, in which city routes pass. */
  headings: number[];
}

export interface RegionalStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** Heading of each shape a bus can be boarded on here. */
  shapes: Map<string, number>;
}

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

export interface Unmatched {
  stop_id: string;
  stop_name: string;
  shapes: string[];
  nearest: number;
  meters: number;
}

const turn = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

export function matchRegionalStops(city: CityPole[], regional: RegionalStop[]): { matches: StopMatch[]; unmatched: Unmatched[] } {
  const matches: StopMatch[] = [];
  const unmatched: Unmatched[] = [];
  for (const stop of regional) {
    const near = city
      .map((pole) => ({ pole, meters: Math.round(distanceMeters(stop.lat, stop.lng, pole.lat, pole.lng)) }))
      .filter((c) => c.meters <= STATION_MAX_M)
      .sort((a, b) => a.meters - b.meters);
    if (!near.length) continue;
    const match = ({ pole, meters }: (typeof near)[number], kind: StopMatch["kind"], shapes?: string[]): StopMatch => ({
      stop_id: stop.id, stop_name: stop.name, code: pole.code, name: pole.name, meters, kind, ...(shapes && { shapes }),
    });

    const byPole = new Map<(typeof near)[number], string[]>();
    const left: string[] = [];
    for (const [shape, heading] of stop.shapes) {
      const own = near.find((c) => c.meters <= POLE_MAX_M && c.pole.headings.some((h) => turn(h, heading) < MAX_TURN_DEG));
      if (own) byPole.set(own, [...(byPole.get(own) ?? []), shape]);
      else left.push(shape);
    }

    // Inside a bus station the way a bus faces says nothing about the street.
    const isStation = /(^|\s)АС(\s|$)|Автовокзал/.test(stop.name);
    if (isStation && (left.length || byPole.size > 1 || [...byPole.keys()].some((c) => c.meters > KERB_MAX_M))) {
      const named = near.filter((c) => /Автостанція|Автовокзал|[Вв]окзал/.test(c.pole.name));
      matches.push(...(named.length ? named : near).map((c) => match(c, "station")));
      continue;
    }
    const split = byPole.size > 1 || left.length > 0;
    for (const [c, shapes] of byPole) matches.push(match(c, "pole", split ? shapes.sort() : undefined));
    if (left.length) {
      unmatched.push({ stop_id: stop.id, stop_name: stop.name, shapes: left.sort(), nearest: near[0].pole.code, meters: near[0].meters });
    }
  }
  matches.sort((a, b) => a.code - b.code || a.stop_id.localeCompare(b.stop_id));
  return { matches, unmatched };
}

/** The direction of travel, in degrees from north, at each of a trip's stops. */
export function headings(stops: LatLng[], shape: LatLng[]): number[] {
  const [lat0] = stops[0];
  const xy = ([lat, lng]: LatLng): [number, number] => [lng * 111_320 * Math.cos((lat0 * Math.PI) / 180), lat * 111_320];
  const line = stops.map(xy);

  // Where each point falls on the path, in order: a later stop is never
  // matched to an earlier pass of the same street.
  const walk = (path: [number, number][]) => {
    let from = { seg: 0, t: 0 };
    return line.map(([px, py]) => {
      let best = { d: Infinity, seg: from.seg, t: from.t };
      for (let i = from.seg; i < path.length - 1; i++) {
        const [ax, ay] = path[i];
        const [dx, dy] = [path[i + 1][0] - ax, path[i + 1][1] - ay];
        const len2 = dx * dx + dy * dy;
        if (!len2) continue;
        const t = Math.min(1, Math.max(i === from.seg ? from.t : 0, ((px - ax) * dx + (py - ay) * dy) / len2));
        const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
        if (d < best.d - 1) best = { d, seg: i, t };
        else if (best.d < SHAPE_MAX_M && d > 600) break; // past this stop; a later pass is another visit
      }
      from = best;
      // Over 30 m, so one short crooked segment does not decide.
      let end = best.seg + 1;
      const delta = () => [path[end][0] - path[best.seg][0], path[end][1] - path[best.seg][1]];
      while (Math.hypot(...delta()) < 30 && end + 1 < path.length) end++;
      const [x, y] = delta();
      return { d: best.d, heading: ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360 };
    });
  };

  const between = walk(line);
  const along = shape.length > 1 ? walk(shape.map(xy)) : between;
  return along.map((a, i) => (a.d <= SHAPE_MAX_M ? a : between[i]).heading);
}

/** The directions a pole is for, out of every way its trips leave it. */
export function mainHeadings(ways: { heading: number; trips: number }[]): number[] {
  const total = ways.reduce((sum, w) => sum + w.trips, 0);
  return ways
    .filter((w) => {
      const same = ways.filter((o) => turn(o.heading, w.heading) < MAX_TURN_DEG);
      return same.reduce((sum, o) => sum + o.trips, 0) >= total * MIN_HEADING_SHARE;
    })
    .map((w) => w.heading);
}

type Row = Record<string, string>;

function readCsv(zip: string, file: string): Row[] {
  const text = execFileSync("unzip", ["-p", zip, file], { maxBuffer: 1e9 }).toString("utf8").replace(/^\uFEFF/, "");
  const cells = (line: string) =>
    line.includes('"')
      ? [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1]?.replaceAll('""', '"') ?? m[2])
      : line.split(",");
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const names = cells(header);
  return lines.map((line) => {
    const values = cells(line);
    return Object.fromEntries(names.map((n, i) => [n, values[i] ?? ""]));
  });
}

interface Visit {
  stop: string;
  /** shape_id, or the route and direction for a trip that has none. */
  shape: string;
  heading: number;
  trips: number;
  last: boolean;
}

/** Every stop of every distinct run in a feed, with the way the bus is going. */
function readVisits(zip: string): { stops: Map<string, Row>; visits: Visit[] } {
  const stops = new Map(readCsv(zip, "stops.txt").map((s) => [s.stop_id, s]));
  const point = (r: Row, lat: string, lng: string): LatLng => [Number(r[lat]), Number(r[lng])];
  const shapes = Map.groupBy(readCsv(zip, "shapes.txt"), (p) => p.shape_id);
  const calls = Map.groupBy(readCsv(zip, "stop_times.txt"), (t) => t.trip_id);
  const runs = new Map<string, Visit[]>();
  for (const trip of readCsv(zip, "trips.txt")) {
    const ids = (calls.get(trip.trip_id) ?? [])
      .sort((a, b) => Number(a.stop_sequence) - Number(b.stop_sequence))
      .map((c) => c.stop_id)
      .filter((id) => stops.has(id));
    const shape = trip.shape_id || `${trip.route_id}:${trip.direction_id}`;
    const run = `${shape} ${ids.join()}`;
    if (ids.length < 2) continue;
    const known = runs.get(run);
    if (known) {
      for (const v of known) v.trips++;
      continue;
    }
    const path = (shapes.get(trip.shape_id) ?? [])
      .sort((a, b) => Number(a.shape_pt_sequence) - Number(b.shape_pt_sequence))
      .map((p) => point(p, "shape_pt_lat", "shape_pt_lon"));
    const ways = headings(ids.map((id) => point(stops.get(id)!, "stop_lat", "stop_lon")), path);
    runs.set(run, ids.map((stop, i) => ({ stop, shape, heading: ways[i], trips: 1, last: i === ids.length - 1 })));
  }
  return { stops, visits: [...runs.values()].flat() };
}

interface LadStop {
  code: number;
  name: string;
  location: LatLng;
}

/** lad's stops, with the headings of the city feed's stop each was made from. */
function cityPoles(lad: LadStop[], { stops, visits }: ReturnType<typeof readVisits>): CityPole[] {
  const byStop = Map.groupBy(visits, (v) => v.stop);
  return lad.map(({ code, name, location: [lat, lng] }) => {
    const here = [...stops.values()].filter((s) => distanceMeters(lat, lng, Number(s.stop_lat), Number(s.stop_lon)) < 3);
    const own = here.find((s) => s.stop_name.includes(`(${code})`)) ?? here[0];
    if (!own) console.warn(`lad stop ${code} ${name} is not in the city feed`);
    return { code, name, lat, lng, headings: mainHeadings(byStop.get(own?.stop_id ?? "") ?? []) };
  });
}

function regionalStops({ stops, visits }: ReturnType<typeof readVisits>): RegionalStop[] {
  // A bus that ends its run here cannot be boarded: no place on the board.
  return [...Map.groupBy(visits.filter((v) => !v.last), (v) => v.stop)].map(([id, here]) => {
    const s = stops.get(id)!;
    return { id, name: s.stop_name, lat: Number(s.stop_lat), lng: Number(s.stop_lon), shapes: new Map(here.map((v) => [v.shape, v.heading])) };
  });
}

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { headers: { "User-Agent": "lad.lviv.ua timetable import" } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

async function main(outPath: string): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "regional-stops-"));
  try {
    const feed = async (region: string) => {
      const zip = join(dir, `${region}.zip`);
      writeFileSync(zip, Buffer.from(await (await get(`https://track.ua-gis.com/gtfs/${region}/static.zip`)).arrayBuffer()));
      return readVisits(zip);
    };
    const [lad, city, regional] = await Promise.all([
      get("https://api.lad.lviv.ua/stops.json").then((r) => r.json() as Promise<LadStop[]>),
      feed("lviv"),
      feed("loda"),
    ]);
    const { matches, unmatched } = matchRegionalStops(cityPoles(lad, city), regionalStops(regional));
    if (!matches.length) throw new Error("No regional stop matched: a feed is empty or has changed");
    writeFileSync(outPath, `[\n${matches.map((m) => JSON.stringify(m)).join(",\n")}\n]\n`);
    for (const u of unmatched) {
      console.warn(`No pole for ${u.stop_name} ${u.stop_id}, ${u.shapes.length} shape(s); nearest is ${u.nearest}, ${u.meters} m`);
    }
    const stops = new Set(matches.map((m) => m.stop_id)).size;
    console.log(`${stops} regional stops matched to ${new Set(matches.map((m) => m.code)).size} lad stops, written to ${outPath}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  await main(process.argv[2] ?? "data/regionalStops.json");
}
