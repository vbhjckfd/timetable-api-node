import type { NextFunction, Request, Response } from "express";
import * as z from "zod/v4";
import { planTrip, TRIP_INPUT } from "../mcp/timetableMcpServer.ts";

const COORDINATES = ["from_lat", "from_lng", "to_lat", "to_lng"] as const;

/** `GET /trip`: the `find_routes_between` MCP tool over REST, same arguments as query parameters. */
export default async (req: Request, res: Response, next: NextFunction) => {
  const query: Record<string, unknown> = { ...req.query };
  // A query string has no numbers; the schema's coordinates take only numbers.
  // An empty value is NaN, which the schema rejects, not Number("") = 0.
  for (const key of COORDINATES) {
    const value = query[key];
    if (typeof value === "string") query[key] = value.trim() ? Number(value) : NaN;
  }

  const args = TRIP_INPUT.safeParse(query);
  if (!args.success) return res.status(400).json({ error: z.prettifyError(args.error) });

  try {
    const plan = await planTrip(args.data);
    if ("error" in plan) return res.status(plan.status).json({ error: plan.error });
    // Live next departures go stale within a minute.
    res.set("Cache-Control", "no-store");
    return res.json(plan.data);
  } catch (error) {
    next(error);
  }
};
