import type { Request, Response } from "express";
import { kyivDate } from "../services/disruptionService.ts";
import { trainTimetable } from "../services/railService.ts";

/**
 * One suburban train number's runs valid on a day, today unless `?date=YYYY-MM-DD`:
 * its calls at the city's stations and whether it runs, with the changes to it.
 * A number like "804/803" names both directions; encode the slash as %2F.
 */
export default (req: Request, res: Response) => {
  const date = typeof req.query.date === "string" ? req.query.date : kyivDate();
  const number = String(req.params.number);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d+(\/\d+)*$/.test(number)) {
    res.status(400).send("Bad argument, expected a train number like 6062 or 804/803 and date=YYYY-MM-DD");
    return;
  }
  const timetable = trainTimetable(number, date);
  if (!timetable) {
    res.status(404).send("Train not found; GET /rail/stations/:id lists the trains at a station");
    return;
  }
  res
    .set("Cache-Control", `public, max-age=0, s-maxage=${5 * 60}`)
    .set("Cache-Tag", "long")
    .json({ date, ...timetable });
};
