import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeChainableCollection, makeReqRes } from "../helpers/mockHelpers.js";

const stops = makeChainableCollection([{ code: 601, name: "Автостанція №2" }]);
vi.mock("../../connections/timetableSqliteDb.js", () => ({ default: { getCollection: () => stops } }));
vi.mock("../../services/disruptionService.js", () => ({ kyivDate: vi.fn(() => "2027-01-11") }));
vi.mock("../../services/regionalService.js", () => ({ regionalDepartures: vi.fn(() => [{ time: "06:30" }]) }));

import getStopRegionalAction from "../../actions/getStopRegionalAction.js";
import { regionalDepartures } from "../../services/regionalService.js";

beforeEach(() => vi.clearAllMocks());

describe("getStopRegionalAction", () => {
  it("answers today's regional departures at a stop", () => {
    const { req, res } = makeReqRes({ stopCode: 601 });
    getStopRegionalAction(req, res);
    expect(regionalDepartures).toHaveBeenCalledWith(601, "2027-01-11");
    expect(res.set).toHaveBeenCalledWith("Cache-Control", "public, max-age=0, s-maxage=300");
    expect(res.json).toHaveBeenCalledWith({ code: 601, date: "2027-01-11", departures: [{ time: "06:30" }] });
  });

  it("takes another day with ?date= and rejects a malformed or impossible one", () => {
    const ok = makeReqRes({ stopCode: 601, query: { date: "2027-01-16" } });
    getStopRegionalAction(ok.req, ok.res);
    expect(regionalDepartures).toHaveBeenCalledWith(601, "2027-01-16");
    for (const date of ["16.01", "2027-13-45"]) {
      const bad = makeReqRes({ stopCode: 601, query: { date } });
      getStopRegionalAction(bad.req, bad.res);
      expect(bad.res.status).toHaveBeenCalledWith(400);
    }
  });

  it("404s an unknown stop, and 503s uncached when the build had no regional feed", () => {
    const unknown = makeReqRes({ stopCode: 9 });
    getStopRegionalAction(unknown.req, unknown.res);
    expect(unknown.res.status).toHaveBeenCalledWith(404);

    regionalDepartures.mockReturnValueOnce(null);
    const missing = makeReqRes({ stopCode: 601 });
    getStopRegionalAction(missing.req, missing.res);
    expect(missing.res.status).toHaveBeenCalledWith(503);
    expect(missing.res.set).toHaveBeenCalledWith("Cache-Control", "no-store");
  });
});
