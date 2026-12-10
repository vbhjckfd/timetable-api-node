import type { Request, Response } from "express";
import { kyivDate } from "../services/disruptionService.ts";
import { railChanges, railData } from "../services/railService.ts";

/**
 * «Міська електричка»: the railway stations inside Lviv and the announced
 * changes to their trains in force today; `?upcoming=1` adds those that start
 * later. The timetable ships with the image, hence "long" like /disruptions.
 */
export default (req: Request, res: Response) => {
  const { stations, generated_at } = railData();
  res
    .set("Cache-Control", `public, max-age=0, s-maxage=${5 * 60}`)
    .set("Cache-Tag", "long")
    .json({
      stations,
      changes: railChanges(kyivDate(), { upcoming: req.query.upcoming === "1" }),
      timetable_scraped_at: generated_at,
    });
};
