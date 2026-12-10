import type { Request, Response } from "express";
import { buildRailGtfs, zipFiles } from "../services/railGtfs.ts";
import { railData, railOverrides } from "../services/railService.ts";

let zip: Buffer | null = null;

/**
 * «Міська електричка» as GTFS static, for trip planners. Timetable and
 * overrides ship with the image, so the zip is built once per process.
 */
export default (_req: Request, res: Response) => {
  zip ??= zipFiles(buildRailGtfs(railData(), railOverrides()));
  res
    .set("Content-Type", "application/zip")
    .set("Content-Disposition", 'attachment; filename="lviv-rail-gtfs.zip"')
    .set("Cache-Control", `public, max-age=3600, s-maxage=${6 * 3600}`)
    .set("Cache-Tag", "long")
    .send(zip);
};
