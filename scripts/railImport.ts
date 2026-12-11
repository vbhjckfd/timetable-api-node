/**
 * Scrapes the suburban trains that call at Lviv's own stations from ElTrain,
 * the Lviv railway's timetable (swrailway.gov.ua/timetable/eltrain, which
 * lv.uz.gov.ua embeds), into data/rail.json.
 *
 * ElTrain has no feed: each station page is a server-rendered table of every
 * train calling there, with its days and the dates the timetable is valid.
 * A train's calls inside the city come from grouping those rows by ElTrain's
 * train id. Run weekly by scripts/railImportWeekly.sh (a local scheduled task), which commits the
 * result, or by hand (`npm run rail:import`): the build itself must not depend
 * on a government site being up.
 */
import { writeFileSync } from "node:fs";
import { runsOn, type RailData, type RailTrain } from "../services/railService.ts";

export interface StationRow {
  /** ElTrain's train id (`?tid=`). */
  tid: number;
  /** The number on the train and the board, e.g. "6063" or "817/818". */
  number: string;
  /** Running days as ElTrain writes them: "щоденно", "крім сб.", "по пт., нд.", "за вказівкою". */
  days: string;
  route: string;
  /** null where the train starts here. */
  arrival: string | null;
  /** null where the train ends here. */
  departure: string | null;
  from: string;
  to: string;
}

const text = (html: string): string =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const time = (cell: string): string | null => (/^\d{2}:\d{2}$/.test(cell) ? cell : null);

export function parseStationPage(html: string): StationRow[] {
  // Every station page has a header naming the station ("ст." or "з.п."); its
  // absence means an error page, not a station with no trains.
  if (!/<b>(ст|з\.п)\.\s/.test(html)) throw new Error("No station header (ст. / з.п.) on the ElTrain page");
  const rows: StationRow[] = [];
  for (const [row] of html.matchAll(/<tr class="onx?" style="CURSOR:pointer;"[\s\S]*?<\/tr>/g)) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
    const tid = /tid=(\d+)/.exec(cells[0] ?? "")?.[1];
    const number = /<a [^>]*>([^<]+)<\/a>/.exec(cells[0] ?? "")?.[1]?.trim();
    if (!tid || !number || cells.length < 8) throw new Error(`Unreadable ElTrain row: ${text(row)}`);
    const [days, route, arrival, departure, from, to] = cells.slice(2, 8).map(text);
    rows.push({ tid: Number(tid), number, days, route, arrival: time(arrival), departure: time(departure), from, to });
  }
  return rows;
}

export interface StationInfo {
  sid: number;
  name: string;
  halt: boolean;
  lat: number;
  lng: number;
}

const minutes = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

export function buildRail(stations: StationInfo[], rowsBySid: Record<number, StationRow[]>): Omit<RailData, "generated_at"> {
  const trains = new Map<number, RailTrain>();
  for (const station of stations) {
    for (const r of rowsBySid[station.sid] ?? []) {
      runsOn(r.days, r.from); // throws on wording the service could not read
      const train = trains.get(r.tid) ?? { id: r.tid, number: r.number, route: r.route, days: r.days, from: r.from, to: r.to, stops: [] };
      train.stops.push({ station: station.sid, arrival: r.arrival, departure: r.departure });
      trains.set(r.tid, train);
    }
  }
  for (const train of trains.values()) {
    const at = (s: RailTrain["stops"][number]) => minutes((s.arrival ?? s.departure)!);
    // Calls inside the city span minutes, so a spread past half a day is one
    // that crosses midnight: its small hours come after the evening.
    const spread = Math.max(...train.stops.map(at)) - Math.min(...train.stops.map(at));
    const key = (s: RailTrain["stops"][number]) => (spread > 720 && at(s) < 720 ? at(s) + 1440 : at(s));
    train.stops.sort((a, b) => key(a) - key(b));
  }
  return {
    stations: stations.map((s) => ({ id: s.sid, name: s.name, halt: s.halt, lat: s.lat, lng: s.lng })),
    // A train that calls at one station only (most end at Львів-Головний) is
    // no ride inside the city.
    trains: [...trains.values()].filter((t) => t.stops.length >= 2),
  };
}

const ELTRAIN = "https://swrailway.gov.ua/timetable/eltrain/";

/**
 * The stations and halts inside the Lviv city hromada, by ElTrain id, plus
 * those outside it that a city bus reaches (a stop of a city route within
 * about 700 m). A fixed list rather than a box on the map: a box takes in
 * stations no city route goes near and misses Брюховичі and Рудне.
 */
export const CITY_STATION_IDS = [
  3740, // Львів-Головний
  5001, // Львів-Приміський
  3838, // Підзамче
  3678, // Клепарів
  3363, // Батарівка
  3986, // Рясне
  3400, // Брюховичі
  3552, // Городоцька
  3346, // 5-й Парк
  4004, // Скнилів
  3983, // Рудне
  3691, // Коновальця
  3851, // Персенківка
  3560, // Зубрівська
  4000, // Сихів
  3656, // Зимна Вода: Рудно, Володимира Великого (А52, А84)
  3649, // Зашків: Зашків, Музей Коновальця (А58, А59)
  3629, // Завадів: Завадів, Народний дім (А58)
  3832, // Підбірці: Підбірці, Сонячна (А61)
  3521, // Дубляни-Львівські: Муроване, Стадіон (А09)
];

/** ElTrain cuts long names short: the names to show instead. */
const FULL_NAMES: Record<number, string> = { 3521: "Дубляни-Львівські" };

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": "lad.lviv.ua timetable import" } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

async function main(outPath: string): Promise<void> {
  // Every station of the Lviv oblast with its coordinates; zp "1" marks a halt.
  const all = JSON.parse(await get(`${ELTRAIN}?JSON=geo_stations&geo=20`)) as
    { name: string; lat: string; lng: string; sid: string; zp: string }[];
  const stations: StationInfo[] = CITY_STATION_IDS.map((sid) => {
    const s = all.find((x) => Number(x.sid) === sid);
    if (!s) throw new Error(`Station ${sid} is gone from ElTrain`);
    return { sid, name: FULL_NAMES[sid] ?? s.name, halt: s.zp === "1", lat: Number(s.lat), lng: Number(s.lng) };
  });
  const rows: Record<number, StationRow[]> = {};
  for (const { sid, name } of stations) {
    rows[sid] = parseStationPage(await get(`${ELTRAIN}?sid=${sid}`));
    console.log(`${name}: ${rows[sid].length} trains`);
    await new Promise((resolve) => setTimeout(resolve, 500)); // one page at a time, gently
  }
  const rail = { generated_at: new Date().toISOString(), ...buildRail(stations, rows) };
  writeFileSync(outPath, JSON.stringify(rail, null, 1) + "\n");
  console.log(`${rail.trains.length} trains at ${rail.stations.length} stations written to ${outPath}`);
}

if (import.meta.main) {
  await main(process.argv[2] ?? "data/rail.json");
}
