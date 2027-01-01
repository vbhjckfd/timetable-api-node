/**
 * Cuts the regional bus feed down to its calls at lad's stops, into
 * database/regionalTimetable.json. Run while the image is built, so the
 * timetable is as fresh as the city's; see services/regionalService.ts.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import matches from "../data/regionalStops.json" with { type: "json" };
import { buildRegionalTimetable, REGIONAL_TIMETABLE_PATH, type StopMatch } from "../services/regionalService.ts";
import { downloadFeed, readCsv } from "./regionalStops.ts";

const FILES = ["agency.txt", "routes.txt", "trips.txt", "stop_times.txt", "calendar.txt", "calendar_dates.txt"];

const dir = mkdtempSync(join(tmpdir(), "regional-timetable-"));
try {
  const zip = await downloadFeed("loda", dir);
  const timetable = buildRegionalTimetable(Object.fromEntries(FILES.map((f) => [f, readCsv(zip, f)])), matches as StopMatch[]);
  const empty = Object.keys(timetable.calls).filter((id) => !timetable.calls[id].length);
  const calls = Object.values(timetable.calls).flat().length;
  if (!calls) throw new Error("No calls at any matched stop: the feed is empty or its stop ids changed");
  if (empty.length) console.warn(`No calls at matched stops ${empty.join(", ")}: rerun npm run regional:stops`);
  writeFileSync(REGIONAL_TIMETABLE_PATH, JSON.stringify(timetable));
  console.log(`${calls} regional calls on ${Object.keys(timetable.routes).length} routes written to ${REGIONAL_TIMETABLE_PATH}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
