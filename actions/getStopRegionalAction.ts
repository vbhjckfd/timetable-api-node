import type { Request, Response } from "express";
import db from "../connections/timetableSqliteDb.ts";
import { kyivDate } from "../services/disruptionService.ts";
import { regionalDepartures } from "../services/regionalService.ts";
import type { StopDoc } from "../types/domain.ts";

/**
 * The oblast's regional buses one can board at a stop on a day, today unless
 * `?date=YYYY-MM-DD`. Timetable only.
 */
export default (req: Request, res: Response) => {
  const code = req.stopCode!;
  const date = typeof req.query.date === "string" ? req.query.date : kyivDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    res.status(400).send("Bad argument, expected date=YYYY-MM-DD");
    return;
  }
  if (!db.getCollection<StopDoc>("stops").findOne({ code })) {
    res.status(404).send(`Bad argument, stop with code ${code} not found`);
    return;
  }
  const departures = regionalDepartures(code, date);
  if (!departures) {
    res.status(503).set("Cache-Control", "no-store").send("The regional timetable is unavailable");
    return;
  }
  res
    .set("Cache-Control", `public, max-age=0, s-maxage=${5 * 60}`)
    .set("Cache-Tag", "short")
    .json({ code, date, departures });
};
