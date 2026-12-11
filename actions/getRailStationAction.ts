import type { Request, Response } from "express";
import { kyivDate } from "../services/disruptionService.ts";
import { stationChanges, stationTimetable } from "../services/railService.ts";

/**
 * The suburban trains calling at one of the city's stations (ElTrain id) on a
 * day, today unless `?date=YYYY-MM-DD`, with the changes in force that day to the trains one boards there.
 * Timetable only: these trains report no position.
 */
export default (req: Request, res: Response) => {
  const date = typeof req.query.date === "string" ? req.query.date : kyivDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d+$/.test(String(req.params.id))) {
    res.status(400).send("Bad argument, expected a numeric station id and date=YYYY-MM-DD");
    return;
  }
  const timetable = stationTimetable(Number(req.params.id), date);
  if (!timetable) {
    res.status(404).send("Station not found; GET /rail lists the city's stations");
    return;
  }
  res
    .set("Cache-Control", `public, max-age=0, s-maxage=${5 * 60}`)
    .set("Cache-Tag", "long")
    .json({ date, ...timetable, changes: stationChanges(timetable.station.id, date) });
};
