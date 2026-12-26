import { describe, expect, it, vi, beforeEach } from "vitest";
import { makeReqRes } from "../helpers/mockHelpers.js";

vi.mock("../../services/railService.js", () => ({
  railData: vi.fn(() => ({ generated_at: "2026-12-10T00:00:00Z", stations: [{ id: 3851, name: "Персенківка" }], trains: [] })),
  railChanges: vi.fn(() => [{ id: "now" }]),
  railOverrides: vi.fn(() => []),
  stationHasTrains: vi.fn(() => false),
  stationChanges: vi.fn(() => [{ id: "here" }]),
  stationTimetable: vi.fn((id) => (id === 3851 ? { station: { id: 3851 }, calls: [{ number: "6063" }] } : null)),
  trainTimetable: vi.fn((n) => (n === "804/803" ? { number: n, runs: [{ route: "Рівне – Львів-Головний" }], changes: [] } : null)),
}));
vi.mock("../../services/railGtfs.js", () => ({
  buildRailGtfs: vi.fn(() => ({ "agency.txt": "a\n" })),
  zipFiles: vi.fn(() => Buffer.from("zip")),
}));
vi.mock("../../services/disruptionService.js", () => ({ kyivDate: vi.fn(() => "2026-12-11") }));

import getRailAction from "../../actions/getRailAction.js";
import getRailStationAction from "../../actions/getRailStationAction.js";
import getRailGtfsAction from "../../actions/getRailGtfsAction.js";
import getRailTrainAction from "../../actions/getRailTrainAction.js";
import { railChanges, stationTimetable, trainTimetable } from "../../services/railService.js";
import { buildRailGtfs } from "../../services/railGtfs.js";

beforeEach(() => vi.clearAllMocks());

describe("getRailAction", () => {
  it("lists the stations and today's changes, on a short CDN TTL", () => {
    const { req, res } = makeReqRes();
    getRailAction(req, res);
    expect(railChanges).toHaveBeenCalledWith("2026-12-11", { upcoming: false });
    expect(res.set).toHaveBeenCalledWith("Cache-Control", "public, max-age=0, s-maxage=300");
    expect(res.set).toHaveBeenCalledWith("Cache-Tag", "long");
    expect(res.json).toHaveBeenCalledWith({
      stations: [{ id: 3851, name: "Персенківка", no_trains: true }],
      changes: [{ id: "now" }],
      timetable_scraped_at: "2026-12-10T00:00:00Z",
    });
  });

  it("adds changes announced for later with upcoming=1", () => {
    const { req, res } = makeReqRes({ query: { upcoming: "1" } });
    getRailAction(req, res);
    expect(railChanges).toHaveBeenCalledWith("2026-12-11", { upcoming: true });
  });
});

describe("getRailStationAction", () => {
  it("answers a station's trains for today", () => {
    const { req, res } = makeReqRes({ params: { id: "3851" } });
    getRailStationAction(req, res);
    expect(stationTimetable).toHaveBeenCalledWith(3851, "2026-12-11");
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ date: "2026-12-11", station: { id: 3851 }, calls: [{ number: "6063" }], changes: [{ id: "here" }] }),
    );
  });

  it("takes another day with ?date=", () => {
    const { req, res } = makeReqRes({ params: { id: "3851" }, query: { date: "2026-12-25" } });
    getRailStationAction(req, res);
    expect(stationTimetable).toHaveBeenCalledWith(3851, "2026-12-25");
  });

  it("rejects a malformed date and 404s an unknown station", () => {
    const bad = makeReqRes({ params: { id: "3851" }, query: { date: "25.12" } });
    getRailStationAction(bad.req, bad.res);
    expect(bad.res.status).toHaveBeenCalledWith(400);

    const unknown = makeReqRes({ params: { id: "1" } });
    getRailStationAction(unknown.req, unknown.res);
    expect(unknown.res.status).toHaveBeenCalledWith(404);
  });
});

describe("getRailGtfsAction", () => {
  it("serves the timetable as a GTFS zip, built once", () => {
    const first = makeReqRes();
    getRailGtfsAction(first.req, first.res);
    getRailGtfsAction(makeReqRes().req, makeReqRes().res);
    expect(first.res.set).toHaveBeenCalledWith("Content-Type", "application/zip");
    expect(first.res.set).toHaveBeenCalledWith("Content-Disposition", 'attachment; filename="lviv-rail-gtfs.zip"');
    expect(first.res.send).toHaveBeenCalledWith(Buffer.from("zip"));
    expect(buildRailGtfs).toHaveBeenCalledTimes(1);
  });
});

describe("getRailTrainAction", () => {
  it("answers a train number's runs for today, a slash in the number allowed", () => {
    const { req, res } = makeReqRes({ params: { number: "804/803" } });
    getRailTrainAction(req, res);
    expect(trainTimetable).toHaveBeenCalledWith("804/803", "2026-12-11");
    expect(res.set).toHaveBeenCalledWith("Cache-Tag", "long");
    expect(res.json).toHaveBeenCalledWith({ date: "2026-12-11", number: "804/803", runs: [{ route: "Рівне – Львів-Головний" }], changes: [] });
  });

  it("rejects a malformed number or date and 404s an unknown train", () => {
    const bad = makeReqRes({ params: { number: "<x>" } });
    getRailTrainAction(bad.req, bad.res);
    expect(bad.res.status).toHaveBeenCalledWith(400);

    const badDate = makeReqRes({ params: { number: "6062" }, query: { date: "25.12" } });
    getRailTrainAction(badDate.req, badDate.res);
    expect(badDate.res.status).toHaveBeenCalledWith(400);

    const unknown = makeReqRes({ params: { number: "1" } });
    getRailTrainAction(unknown.req, unknown.res);
    expect(unknown.res.status).toHaveBeenCalledWith(404);
  });
});
