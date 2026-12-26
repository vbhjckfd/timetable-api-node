/**
 * «Міська електричка»: the suburban trains that call at stations inside Lviv,
 * from data/rail.json (scraped by scripts/railImport.ts) with the hand-edited
 * changes in data/railOverrides.json laid over it.
 *
 * There is no live position for these trains: everything here is the
 * timetable, and a train runs on the days and between the dates it names.
 */
import * as z from "zod/v4";
import rawRail from "../data/rail.json" with { type: "json" };
import rawOverrides from "../data/railOverrides.json" with { type: "json" };
import { distanceMeters } from "../utils/appHelpers.ts";

export interface RailStation {
  /** ElTrain's station id (`?sid=`). */
  id: number;
  name: string;
  /** A halt (зупинний пункт): a platform with no station building or staff. */
  halt: boolean;
  lat: number;
  lng: number;
}

export interface RailStop {
  station: number;
  /** null where the train starts. */
  arrival: string | null;
  /** null where the train ends. */
  departure: string | null;
}

export interface RailTrain {
  /** ElTrain's train id (`?tid=`). */
  id: number;
  number: string;
  /** Its whole run, e.g. "Ходорів – Львів-Приміський"; most of it lies outside the city. */
  route: string;
  /** Running days in ElTrain's wording; see runsOn. */
  days: string;
  /** The dates, inclusive, this timetable is valid. */
  from: string;
  to: string;
  /** Its calls at stations inside the city only, in order. */
  stops: RailStop[];
}

export interface RailData {
  generated_at: string;
  stations: RailStation[];
  trains: RailTrain[];
}

const WEEKDAYS = ["нд.", "пн.", "вт.", "ср.", "чт.", "пт.", "сб."];

/** The day of the week (0 = Sunday) of a YYYY-MM-DD calendar date. */
const weekday = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

function dayList(list: string, days: string): Set<number> {
  const parts = list.split(/,\s*/);
  const indexes = parts.map((p) => WEEKDAYS.indexOf(p.trim()));
  if (indexes.some((i) => i < 0)) throw new Error(`Unreadable running days «${days}»`);
  return new Set(indexes);
}

/**
 * Whether a train with these running days (ElTrain's wording) runs on a date.
 * «за вказівкою» is a train the railway runs only when it orders one, so it is
 * never a regular run.
 */
export function runsOn(days: string, date: string): boolean {
  const mask = days.trim();
  if (mask === "щоденно") return true;
  if (mask === "за вказівкою") return false;
  const except = /^крім (.+)$/.exec(mask);
  if (except) return !dayList(except[1], days).has(weekday(date));
  const only = /^по (.+)$/.exec(mask);
  if (only) return dayList(only[1], days).has(weekday(date));
  throw new Error(`Unreadable running days «${days}»`);
}

const zIsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const zTime = z.string().regex(/^\d{2}:\d{2}$/).nullable();

/**
 * A change the railway announced that ElTrain does not show (yet): a train
 * cancelled for some days, or an extra or seasonal one. A changed timetable is
 * a cancellation plus an added train. Edited by hand like data/disruptions.json.
 */
export const zRailOverride = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: z.enum(["cancelled", "added"]),
  reason: z.string().min(1),
  since: zIsoDate,
  until: zIsoDate.nullable().default(null),
  /** For a cancellation: the train numbers it takes off. */
  trains: z.array(z.string().min(1)).default([]),
  /** For an added train: its calls at the city's stations, by ElTrain station id. */
  train: z
    .object({
      number: z.string().min(1),
      route: z.string().min(1),
      days: z.string().default("щоденно"),
      stops: z.array(z.object({ station: z.number().int(), arrival: zTime, departure: zTime })).min(1),
    })
    .nullable()
    .default(null),
  note: z.string().nullable().default(null),
  source: z.string().nullable().default(null),
  url: z.url().nullable().default(null),
});

export type RailOverride = z.infer<typeof zRailOverride>;

/** Throws on a malformed file, so a bad edit fails the deploy instead of a request. */
export function parseRailOverrides(raw: unknown): RailOverride[] {
  const entries = z.array(zRailOverride).parse(raw);
  const ids = new Set<string>();
  for (const e of entries) {
    if (ids.has(e.id)) throw new Error(`Duplicate rail override id «${e.id}»`);
    ids.add(e.id);
    if (e.until && e.until < e.since) throw new Error(`Rail override «${e.id}» ends before it starts`);
    if (e.kind === "cancelled" && !e.trains.length) throw new Error(`Rail override «${e.id}» cancels no train`);
    if (e.kind === "added" && !e.train) throw new Error(`Rail override «${e.id}» adds no train`);
    if (e.train) runsOn(e.train.days, e.since);
  }
  return entries;
}

const RAIL = rawRail as RailData;
const OVERRIDES = parseRailOverrides(rawOverrides);

export const railData = (): RailData => RAIL;
export const railOverrides = (): RailOverride[] => OVERRIDES;

/**
 * Straight-line metres that make about seven minutes on foot (streets add ~30%, 80 m a minute):
 * enough for Приміський вокзал stop, 416 m from Львів-Приміський.
 */
const TRANSFER_WALK_METERS = 450;

/** The rail station within a seven-minute walk of a point, nearest first; null when there is none. */
export function railStationNear(
  lat: number,
  lng: number,
  stations: RailStation[] = RAIL.stations,
): { id: number; name: string; distance: number } | null {
  let best: { id: number; name: string; distance: number } | null = null;
  for (const s of stations) {
    const distance = Math.round(distanceMeters(lat, lng, s.lat, s.lng));
    if (distance <= TRANSFER_WALK_METERS && (!best || distance < best.distance)) {
      best = { id: s.id, name: s.name, distance };
    }
  }
  return best;
}

type NearbyRail = { rail_station: { id: number; distance: number } | null };

/** Along one run of stops, a station names only the stop closest to it; the rest drop it. */
export function keepClosestRailStation<T extends NearbyRail>(stops: T[]): T[] {
  const closest = new Map<number, number>();
  for (const s of stops) {
    const r = s.rail_station;
    if (r && r.distance < (closest.get(r.id) ?? Infinity)) closest.set(r.id, r.distance);
  }
  const kept = new Set<number>();
  return stops.map((s) => {
    const r = s.rail_station;
    if (!r || kept.has(r.id) || closest.get(r.id) !== r.distance) return r ? { ...s, rail_station: null } : s;
    kept.add(r.id);
    return s;
  });
}

/** The changes in force on a date; with upcoming, also those announced for a later one. */
export function railChanges(date: string, { upcoming = false } = {}, overrides: RailOverride[] = OVERRIDES): RailOverride[] {
  return overrides.filter((o) => (upcoming || o.since <= date) && (!o.until || date <= o.until));
}

const boardsAt = (stops: { station: number }[], stationId: number): boolean => {
  const at = stops.findIndex((s) => s.station === stationId);
  return at >= 0 && at < stops.length - 1;
};

/**
 * Whether any train to board at a station runs on a date or later. False is a
 * station the timetable left behind, not one with a quiet day.
 */
export function stationHasTrains(
  stationId: number,
  date: string,
  data: RailData = RAIL,
  overrides: RailOverride[] = OVERRIDES,
): boolean {
  return (
    data.trains.some((t) => date <= t.to && t.days !== "за вказівкою" && boardsAt(t.stops, stationId)) ||
    railChanges(date, { upcoming: true }, overrides).some((o) => o.train && boardsAt(o.train.stops, stationId))
  );
}

/** The changes in force on a date to trains one boards at a station. */
export function stationChanges(
  stationId: number,
  date: string,
  data: RailData = RAIL,
  overrides: RailOverride[] = OVERRIDES,
): RailOverride[] {
  const here = data.trains.filter((t) => boardsAt(t.stops, stationId)).map((t) => t.number);
  return railChanges(date, {}, overrides).filter((o) =>
    o.train ? boardsAt(o.train.stops, stationId) : o.trains.some((n) => here.some((number) => sameTrain(number, n))),
  );
}

export interface RailCall {
  number: string;
  route: string;
  days: string;
  /** At this station; null where the train starts here. */
  arrival: string | null;
  /** At this station; null where the train ends here. */
  departure: string | null;
  /** All its calls inside the city, in order, this one among them. */
  stops: { id: number; name: string; arrival: string | null; departure: string | null }[];
  /** The id of the announced change that added it, if one did. */
  change: string | null;
}

export const sameTrain = (number: string, wanted: string): boolean => number === wanted || number.split("/").includes(wanted);

/**
 * The trains to board at a station on a date (Lviv calendar day), in time order,
 * so those with a later call in the city:
 * those whose days and dates take in the date, less announced cancellations,
 * plus announced extra trains. null for a station not on the list.
 */
export function stationTimetable(
  stationId: number,
  date: string,
  data: RailData = RAIL,
  overrides: RailOverride[] = OVERRIDES,
): { station: RailStation; calls: RailCall[] } | null {
  const station = data.stations.find((s) => s.id === stationId);
  if (!station) return null;
  const names = new Map(data.stations.map((s) => [s.id, s.name]));
  const inForce = railChanges(date, {}, overrides);
  const cancelled = inForce.flatMap((o) => (o.kind === "cancelled" ? o.trains : []));
  const running: (Omit<RailTrain, "id" | "from" | "to"> & { change: string | null })[] = [
    ...data.trains
      .filter((t) => t.from <= date && date <= t.to && runsOn(t.days, date))
      .filter((t) => !cancelled.some((n) => sameTrain(t.number, n)))
      .map((t) => ({ ...t, change: null })),
    ...inForce.flatMap((o) => (o.train && runsOn(o.train.days, date) ? [{ ...o.train, change: o.id }] : [])),
  ];
  const calls: RailCall[] = [];
  for (const t of running) {
    // Its last call in the city (where it ends, or leaves for the suburbs) is
    // no boarding for a ride in the city.
    if (!boardsAt(t.stops, stationId)) continue;
    const at = t.stops.findIndex((s) => s.station === stationId);
    const here = t.stops[at];
    calls.push({
      number: t.number,
      route: t.route,
      days: t.days,
      arrival: here.arrival,
      departure: here.departure,
      stops: t.stops.map((s) => ({ id: s.station, name: names.get(s.station) ?? String(s.station), arrival: s.arrival, departure: s.departure })),
      change: t.change,
    });
  }
  const at = (c: RailCall) => (c.departure ?? c.arrival)!;
  calls.sort((a, b) => at(a).localeCompare(at(b)));
  return { station, calls };
}

export interface RailRun {
  route: string;
  days: string;
  /** The dates, inclusive, this run's timetable is valid; to is null for an open-ended extra train. */
  from: string;
  to: string | null;
  /** Whether it runs on the asked date: its days take it in and no announced cancellation covers it. */
  today: boolean;
  stops: RailCall["stops"];
  /** The id of the announced change that added it, if one did. */
  change: string | null;
}

/**
 * One train number's runs whose timetable is valid on a date (a number can
 * cover both directions or several timetables), in time order, and the changes
 * to it in force that day. null for a number neither the timetable nor a change knows.
 */
export function trainTimetable(
  number: string,
  date: string,
  data: RailData = RAIL,
  overrides: RailOverride[] = OVERRIDES,
): { number: string; runs: RailRun[]; changes: RailOverride[] } | null {
  const known = data.trains.some((t) => t.number === number) || overrides.some((o) => o.train?.number === number);
  if (!known) return null;
  const names = new Map(data.stations.map((s) => [s.id, s.name]));
  const changes = railChanges(date, {}, overrides).filter((o) =>
    o.train ? o.train.number === number : o.trains.some((n) => sameTrain(number, n)),
  );
  const cancelled = changes.some((o) => o.kind === "cancelled");
  const stops = (list: RailStop[]) =>
    list.map((s) => ({ id: s.station, name: names.get(s.station) ?? String(s.station), arrival: s.arrival, departure: s.departure }));
  const runs: RailRun[] = [
    ...data.trains
      .filter((t) => t.number === number && t.from <= date && date <= t.to)
      .map((t) => ({ route: t.route, days: t.days, from: t.from, to: t.to, today: !cancelled && runsOn(t.days, date), stops: stops(t.stops), change: null })),
    ...changes.flatMap((o) =>
      o.train
        ? [{ route: o.train.route, days: o.train.days, from: o.since, to: o.until, today: runsOn(o.train.days, date), stops: stops(o.train.stops), change: o.id }]
        : [],
    ),
  ];
  const first = (r: RailRun) => (r.stops[0].departure ?? r.stops[0].arrival)!;
  runs.sort((a, b) => first(a).localeCompare(first(b)));
  return { number, runs, changes };
}
