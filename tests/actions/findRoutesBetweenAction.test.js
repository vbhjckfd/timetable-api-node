import { describe, expect, it, vi, beforeEach } from "vitest";
import { makeReqRes } from "../helpers/mockHelpers.js";

vi.mock("../../mcp/timetableMcpServer.js", async (importOriginal) => ({
  ...(await importOriginal()),
  planTrip: vi.fn(),
}));

import findRoutesBetweenAction from "../../actions/findRoutesBetweenAction.js";
import { planTrip } from "../../mcp/timetableMcpServer.js";

beforeEach(() => vi.clearAllMocks());

describe("findRoutesBetweenAction", () => {
  it("plans from query-string stops and coordinates and answers with the trip", async () => {
    planTrip.mockResolvedValue({ data: { options: [{ route: "Т30" }] } });
    const { req, res, next } = makeReqRes({
      query: { from_stop_id: "707", to_lat: "49.8418", to_lng: "24.0315", arrive_by: "08:30" },
    });

    await findRoutesBetweenAction(req, res, next);

    expect(planTrip).toHaveBeenCalledWith({ from_stop_id: 707, to_lat: 49.8418, to_lng: 24.0315, arrive_by: "08:30" });
    expect(res.set).toHaveBeenCalledWith("Cache-Control", "no-store");
    expect(res.json).toHaveBeenCalledWith({ options: [{ route: "Т30" }] });
  });

  it("rejects malformed coordinates without planning", async () => {
    const { req, res, next } = makeReqRes({ query: { from_lat: "north", from_lng: "24", to_stop_id: "1" } });

    await findRoutesBetweenAction(req, res, next);

    expect(planTrip).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: expect.stringContaining("from_lat") });
  });

  it("rejects an empty coordinate instead of reading it as 0", async () => {
    const { req, res, next } = makeReqRes({ query: { from_lat: "", from_lng: "24", to_stop_id: "1" } });

    await findRoutesBetweenAction(req, res, next);

    expect(planTrip).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: expect.stringContaining("from_lat") });
  });

  it("passes the planner's complaint on with its status", async () => {
    planTrip.mockResolvedValue({ error: "Stop 9999 not found.", status: 404 });
    const { req, res, next } = makeReqRes({ query: { from_stop_id: "9999", to_stop_id: "707" } });

    await findRoutesBetweenAction(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: "Stop 9999 not found." });
  });
});
