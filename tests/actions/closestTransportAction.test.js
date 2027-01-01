import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../connections/timetableSqliteDb.js", () => ({
  default: { getCollection: vi.fn() },
}));

vi.mock("../../services/microgizService.js", () => ({
  getVehiclesLocations: vi.fn(),
  getRegionalVehicles: vi.fn(),
}));

vi.mock("../../services/regionalService.js", () => ({
  regionalRouteNumber: (id) => ({ 2193: "133А" })[id],
}));

vi.mock("../../utils/appHelpers.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getRouteColor: vi.fn(() => "#ff0000"),
    getRouteTextColor: vi.fn(() => "#FFFFFF"),
    formatRouteName: vi.fn((n) => n),
    getRouteType: vi.fn(() => "bus"),
    isLowFloor: vi.fn(() => false),
    getTodayServiceIds: vi.fn().mockResolvedValue(["SVC1"]),
  };
});

vi.mock("gtfs", () => ({
  getTrips: vi.fn(),
}));

import closestTransportAction from "../../actions/closestTransportAction.js";
import db from "../../connections/timetableSqliteDb.js";
import { getRegionalVehicles, getVehiclesLocations } from "../../services/microgizService.js";
import { getTrips } from "gtfs";

const TARGET_LAT = 49.845;
const TARGET_LON = 24.023;

const mockRoute = {
  external_id: "EXT1",
  short_name: "А01",
  trip_direction_map: { TRIP1: 0 },
};

// Vehicle near the target point
const nearVehicleEntity = {
  vehicle: {
    vehicle: { id: "VH1", licensePlate: "BC-1" },
    position: { latitude: TARGET_LAT, longitude: TARGET_LON, bearing: 45 },
    trip: { routeId: "EXT1", tripId: "TRIP1" },
  },
};

// Vehicle far from the target point
const farVehicleEntity = {
  vehicle: {
    vehicle: { id: "VH2", licensePlate: "BC-2" },
    position: {
      latitude: TARGET_LAT + 0.05,
      longitude: TARGET_LON,
      bearing: 90,
    },
    trip: { routeId: "EXT1", tripId: "TRIP2" },
  },
};

const mockTrip = { trip_id: "TRIP1", route_id: "EXT1" };

function makeRes() {
  return {
    set: vi.fn().mockReturnThis(),
    send: vi.fn().mockReturnThis(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("closestTransportAction", () => {
  it("returns empty array when no vehicles are nearby", async () => {
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([mockRoute]),
    });
    getVehiclesLocations.mockResolvedValue([farVehicleEntity]);
    getTrips.mockResolvedValue([]);

    const req = {
      query: { latitude: String(TARGET_LAT), longitude: String(TARGET_LON) },
    };
    const res = makeRes();
    await closestTransportAction(req, res, vi.fn());

    expect(res.send).toHaveBeenCalledWith([]);
  });

  it("returns only vehicles within 1km", async () => {
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([mockRoute]),
    });
    getVehiclesLocations.mockResolvedValue([
      nearVehicleEntity,
      farVehicleEntity,
    ]);
    getTrips.mockResolvedValue([mockTrip]);

    const req = {
      query: { latitude: String(TARGET_LAT), longitude: String(TARGET_LON) },
    };
    const res = makeRes();
    await closestTransportAction(req, res, vi.fn());

    const result = res.send.mock.calls[0][0];
    expect(Array.isArray(result)).toBe(true);
    const ids = result.map((v) => v.id);
    expect(ids).toContain("VH1");
    expect(ids).not.toContain("VH2");
  });

  it("widens the search to the radius query param", async () => {
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([mockRoute]),
    });
    // farVehicleEntity sits ~5.6 km north of the target.
    getVehiclesLocations.mockResolvedValue([nearVehicleEntity, farVehicleEntity]);
    getTrips.mockResolvedValue([mockTrip]);

    const res = makeRes();
    await closestTransportAction(
      { query: { latitude: String(TARGET_LAT), longitude: String(TARGET_LON), radius: "6000" } },
      res,
      vi.fn(),
    );
    // Clamped to 3 km, so the far vehicle stays out.
    expect(res.send.mock.calls[0][0].map((v) => v.id)).toEqual(["VH1"]);

    const near = {
      vehicle: {
        ...farVehicleEntity.vehicle,
        position: { latitude: TARGET_LAT + 0.015, longitude: TARGET_LON, bearing: 0 },
      },
    };
    getVehiclesLocations.mockResolvedValue([nearVehicleEntity, near]);
    const res2 = makeRes();
    await closestTransportAction(
      { query: { latitude: String(TARGET_LAT), longitude: String(TARGET_LON), radius: "2000" } },
      res2,
      vi.fn(),
    );
    // ~1.7 km away: outside the 1 km default, inside radius=2000.
    expect(res2.send.mock.calls[0][0].map((v) => v.id)).toEqual(["VH1", "VH2"]);
  });

  it("returns vehicle with location and bearing fields", async () => {
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([mockRoute]),
    });
    getVehiclesLocations.mockResolvedValue([nearVehicleEntity]);
    getTrips.mockResolvedValue([mockTrip]);

    const req = {
      query: { latitude: String(TARGET_LAT), longitude: String(TARGET_LON) },
    };
    const res = makeRes();
    await closestTransportAction(req, res, vi.fn());

    expect(res.send).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          id: "VH1",
          location: [TARGET_LAT, TARGET_LON],
          bearing: 45,
        }),
      ]),
    );
  });
});

describe("closestTransportAction with regional=1", () => {
  const bus = (id, { age = 30, trip = "21855_3_1", route = "2193", latitude = TARGET_LAT } = {}) => ({
    vehicle: {
      vehicle: { id, licensePlate: "BC2667AA" },
      position: { latitude, longitude: TARGET_LON, bearing: 197, speed: 3 },
      trip: { routeId: route, tripId: trip },
      timestamp: Math.floor(Date.now() / 1000) - age,
    },
  });
  const query = { latitude: String(TARGET_LAT), longitude: String(TARGET_LON) };
  const ask = async (q) => {
    const res = makeRes();
    await closestTransportAction({ query: q }, res, vi.fn());
    return res.send.mock.calls[0][0];
  };

  beforeEach(() => {
    db.getCollection.mockReturnValue({ find: vi.fn().mockReturnValue([mockRoute]) });
    getVehiclesLocations.mockResolvedValue([nearVehicleEntity]);
    getTrips.mockResolvedValue([mockTrip]);
  });

  it("adds the regional buses nearby, marked, under ids no city vehicle has", async () => {
    getRegionalVehicles.mockResolvedValue([bus("4932"), bus("far", { latitude: TARGET_LAT + 0.05 })]);
    const result = await ask({ ...query, regional: "1" });
    expect(result.map((v) => v.id)).toEqual(["VH1", "regional-4932"]);
    expect(result[1]).toEqual({
      id: "regional-4932",
      regional: true,
      color: "#6b6b6b",
      text_color: "#FFFFFF",
      route: "133А",
      vehicle_type: "bus",
      routeId: "2193",
      direction: null,
      location: [TARGET_LAT, TARGET_LON],
      bearing: 197,
      speed: 3,
      lowfloor: false,
    });
  });

  it("leaves out parked buses, old fixes and unknown routes", async () => {
    getRegionalVehicles.mockResolvedValue([
      bus("no trip", { trip: "" }),
      bus("old", { age: 301 }),
      bus("unknown", { route: "9" }),
      bus("ok", { age: 290 }),
    ]);
    expect((await ask({ ...query, regional: "1" })).map((v) => v.id)).toEqual(["VH1", "regional-ok"]);
  });

  it("does not touch the regional feed for clients that did not ask", async () => {
    expect((await ask(query)).map((v) => v.id)).toEqual(["VH1"]);
    expect(getRegionalVehicles).not.toHaveBeenCalled();
  });
});
