import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const metrics = vi.hoisted(() => ({ count: vi.fn(), distribution: vi.fn(), captureException: vi.fn() }));

vi.mock("../../connections/timetableSqliteDb.js", () => ({
  default: { getCollection: vi.fn() },
}));

vi.mock("../../services/microgizService.js", () => ({
  getArrivalTimes: vi.fn(),
  getVehiclesLocations: vi.fn(),
  isGpsLost: vi.fn(),
}));

vi.mock("gtfs", () => ({
  getTrips: vi.fn(),
  getCalendars: vi.fn().mockResolvedValue([{ service_id: "SVC1" }]),
}));

vi.mock("../../utils/metrics.js", () => metrics);

import stopArrivalService, {
  resetPulseMute,
} from "../../services/stopArrivalService.js";
import db from "../../connections/timetableSqliteDb.js";
import {
  getArrivalTimes,
  getVehiclesLocations,
  isGpsLost,
} from "../../services/microgizService.js";
import { getTrips } from "gtfs";

const futureTimeSec = Math.floor(Date.now() / 1000) + 7200; // 2 hours from now

const testStop = {
  code: 1001,
  microgiz_id: "MG1001",
  name: "Central Stop",
  transfers: [
    {
      _id: "x",
      id: "ROUTE1",
      route: "А01",
      color: "#ff0000",
      vehicle_type: "bus",
      shape_id: "S1",
      direction_id: 0,
    },
  ],
};

const mockRoute = {
  external_id: "ROUTE1",
  short_name: "А01",
  trip_shape_map: { TRIP1: "S1" },
  trip_direction_map: { TRIP1: 0 },
  shapes: { S1: [[49.845, 24.023]], S2: [[49.846, 24.024]] },
};

const mockArrivalEntity = {
  tripUpdate: {
    stopTimeUpdate: [{ stopId: "MG1001", arrival: { time: futureTimeSec } }],
    trip: { routeId: "ROUTE1", tripId: "TRIP1" },
    vehicle: { id: "VH1" },
  },
};

const mockVehicleEntity = {
  vehicle: {
    vehicle: { id: "VH1", licensePlate: "BC-1234-AB" },
    position: { latitude: 49.845, longitude: 24.023, bearing: 90 },
    trip: { routeId: "ROUTE1", tripId: "TRIP1" },
  },
};

const mockTrip = {
  trip_id: "TRIP1",
  route_id: "ROUTE1",
  trip_headsign: "Destination (12)",
  wheelchair_accessible: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("stopArrivalService.getTimetableForStop", () => {
  it("returns empty array when no arrivals match the stop", async () => {
    db.getCollection.mockReturnValue({ find: vi.fn().mockReturnValue([]) });
    getArrivalTimes.mockResolvedValue([]);
    getVehiclesLocations.mockResolvedValue([]);

    const result = await stopArrivalService.getTimetableForStop(testStop);

    expect(result).toEqual([]);
  });

  it("filters out arrival entities not matching the stop microgiz_id", async () => {
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([mockRoute]),
    });
    getArrivalTimes.mockResolvedValue([
      {
        tripUpdate: {
          stopTimeUpdate: [
            { stopId: "DIFFERENT_STOP", arrival: { time: futureTimeSec } },
          ],
          trip: { routeId: "ROUTE1", tripId: "TRIP1" },
          vehicle: { id: "VH1" },
        },
      },
    ]);
    getVehiclesLocations.mockResolvedValue([mockVehicleEntity]);
    getTrips.mockResolvedValue([mockTrip]);

    const result = await stopArrivalService.getTimetableForStop(testStop);

    expect(result).toHaveLength(0);
  });

  it("returns formatted timetable entries for matching arrivals", async () => {
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([mockRoute]),
    });
    getArrivalTimes.mockResolvedValue([mockArrivalEntity]);
    getVehiclesLocations.mockResolvedValue([mockVehicleEntity]);
    getTrips.mockResolvedValue([mockTrip]);

    const result = await stopArrivalService.getTimetableForStop(testStop);

    expect(result).toHaveLength(1);
    const entry = result[0];
    expect(entry.route_id).toBe("ROUTE1");
    expect(entry.vehicle_id).toBe("VH1");
    expect(entry.bearing).toBe(90);
    expect(entry.location).toEqual([49.845, 24.023]);
    expect(entry.route).toBe("А01");
    expect(entry.end_stop).toBe("Destination"); // cleanUpStopName strips "(12)"
    expect(entry.arrival_time).toBeDefined();
    expect(entry.time_left).toMatch(/хв$/);
  });

  it("keeps the arrival when the vehicle is missing from the position feed", async () => {
    // trip_updates has a prediction but the vehicle blinked out of the
    // separate position feed (e.g. mid-stop transition) — the arrival must
    // still be returned, just without location/bearing.
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([mockRoute]),
    });
    getArrivalTimes.mockResolvedValue([
      {
        tripUpdate: {
          stopTimeUpdate: [{ stopId: "MG1001", arrival: { time: futureTimeSec } }],
          trip: { routeId: "ROUTE1", tripId: "TRIP1" },
          vehicle: { id: "VH1" },
        },
      },
    ]);
    getVehiclesLocations.mockResolvedValue([]); // no positions
    getTrips.mockResolvedValue([mockTrip]);

    const result = await stopArrivalService.getTimetableForStop(testStop);

    expect(result).toHaveLength(1);
    const entry = result[0];
    expect(entry.route_id).toBe("ROUTE1");
    expect(entry.vehicle_id).toBe("VH1");
    expect(entry.location).toBeUndefined();
    expect(entry.bearing).toBeUndefined();
    expect(entry.lowfloor).toBe(false);
    expect(entry.arrival_time).toBeDefined();
  });

  it("still serves arrivals when the position feed fetch fails", async () => {
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([mockRoute]),
    });
    getArrivalTimes.mockResolvedValue([
      {
        tripUpdate: {
          stopTimeUpdate: [{ stopId: "MG1001", arrival: { time: futureTimeSec } }],
          trip: { routeId: "ROUTE1", tripId: "TRIP1" },
          vehicle: { id: "VH1" },
        },
      },
    ]);
    getVehiclesLocations.mockRejectedValue(new Error("position feed down"));
    getTrips.mockResolvedValue([mockTrip]);

    const result = await stopArrivalService.getTimetableForStop(testStop);

    expect(result).toHaveLength(1);
    expect(result[0].vehicle_id).toBe("VH1");
    expect(result[0].location).toBeUndefined();
    expect(metrics.captureException).toHaveBeenCalled();
    expect(metrics.count).toHaveBeenCalledWith(
      'stop_timetable.positions_unavailable', 1, { stop: "1001" },
    );
  });

  it("ignores a NO_DATA stop_time_update instead of failing the whole stop", async () => {
    // gtfs-eta fences off the stops past its prediction horizon with a
    // stop_time_update that names the stop and carries no times. Reading
    // .arrival.time off it used to throw, and getStopTimetableAction turned
    // that into an empty list — so one fenced trip blanked the whole stop.
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([mockRoute]),
    });
    getArrivalTimes.mockResolvedValue([
      {
        tripUpdate: {
          stopTimeUpdate: [{ stopId: "MG1001", scheduleRelationship: 2 }],
          trip: { routeId: "ROUTE1", tripId: "TRIP2" },
          vehicle: { id: "VH2" },
        },
      },
      {
        tripUpdate: {
          // Relative to the pinned clock, not the module-level futureTimeSec.
          stopTimeUpdate: [{ stopId: "MG1001", arrival: { time: Math.floor(Date.now() / 1000) + 600 } }],
          trip: { routeId: "ROUTE1", tripId: "TRIP1" },
          vehicle: { id: "VH1" },
        },
      },
    ]);
    getVehiclesLocations.mockResolvedValue([mockVehicleEntity]);
    getTrips.mockResolvedValue([mockTrip]);

    const result = await stopArrivalService.getTimetableForStop(testStop);

    expect(result).toHaveLength(1);
    expect(result[0].vehicle_id).toBe("VH1");
  });

  it("filters out past arrivals", async () => {
    const pastTimeSec = Math.floor(Date.now() / 1000) - 600; // 10 minutes ago
    const pastArrival = {
      tripUpdate: {
        stopTimeUpdate: [{ stopId: "MG1001", arrival: { time: pastTimeSec } }],
        trip: { routeId: "ROUTE1", tripId: "TRIP1" },
        vehicle: { id: "VH1" },
      },
    };
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([mockRoute]),
    });
    getArrivalTimes.mockResolvedValue([pastArrival]);
    getVehiclesLocations.mockResolvedValue([mockVehicleEntity]);
    getTrips.mockResolvedValue([mockTrip]);

    const result = await stopArrivalService.getTimetableForStop(testStop);

    expect(result).toHaveLength(0);
  });
});

describe("stopArrivalService.getTimetableForStop — schedule fallback", () => {
  // The departure maps hold Europe/Kyiv wall-clock times and the service day
  // never crosses midnight, so a departure "10 minutes from now" taken off the
  // real clock fell on the next day whenever CI ran after 23:50 Kyiv time and
  // the schedule came back empty. The clock is pinned to noon Kyiv time on the
  // current Kyiv day instead (only Date is faked; timers stay real).
  function kyivNoonToday() {
    const now = new Date();
    const [h, m] = now
      .toLocaleTimeString("en-GB", { timeZone: "Europe/Kyiv", hourCycle: "h23" })
      .split(":")
      .map(Number);
    const minutesFromNoon = h * 60 + m - 12 * 60;
    return new Date(now.getTime() - minutesFromNoon * 60 * 1000);
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(kyivNoonToday());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const scheduledRoute = {
    ...mockRoute,
    stop_departure_time_map: { MG1001: ["12:10"] },
    stop_departure_time_map_workday: { MG1001: ["12:10"] },
    stop_departure_time_map_weekend: { MG1001: ["12:10"] },
  };

  const stopWithSchedule = {
    ...testStop,
    transfers: [{ ...testStop.transfers[0], end_stop_name: "Terminus (3)" }],
  };

  it("serves scheduled departures when the live feed predicts nothing", async () => {
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([scheduledRoute]),
    });
    getArrivalTimes.mockResolvedValue([]);
    getVehiclesLocations.mockResolvedValue([]);
    getTrips.mockResolvedValue([]);

    const result = await stopArrivalService.getTimetableForStop(stopWithSchedule);

    expect(result).toHaveLength(1);
    expect(result[0].scheduled).toBe(true);
    expect(result[0].route).toBe("А01");
    expect(result[0].end_stop).toBe("Terminus");
    expect(result[0].vehicle_id).toBeUndefined();
  });

  it("prefers live arrivals over the schedule", async () => {
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([scheduledRoute]),
    });
    // A fresh entity per call: getTimetableForStop rewrites stopTimeUpdate in
    // place, so a shared fixture cannot be fed to the service twice.
    getArrivalTimes.mockResolvedValue([
      {
        tripUpdate: {
          // Relative to the pinned clock, not the module-level futureTimeSec.
          stopTimeUpdate: [{ stopId: "MG1001", arrival: { time: Math.floor(Date.now() / 1000) + 600 } }],
          trip: { routeId: "ROUTE1", tripId: "TRIP1" },
          vehicle: { id: "VH1" },
        },
      },
    ]);
    getVehiclesLocations.mockResolvedValue([mockVehicleEntity]);
    getTrips.mockResolvedValue([mockTrip]);

    const result = await stopArrivalService.getTimetableForStop(stopWithSchedule);

    expect(result).toHaveLength(1);
    expect(result[0].scheduled).toBeUndefined();
    expect(result[0].vehicle_id).toBe("VH1");
  });

  describe("when one route is live and another is not", () => {
    const silentRoute = { ...scheduledRoute, external_id: "ROUTE2", short_name: "А02" };
    const twoRouteStop = {
      ...stopWithSchedule,
      transfers: [
        ...stopWithSchedule.transfers,
        { ...stopWithSchedule.transfers[0], id: "ROUTE2", route: "А02" },
      ],
    };

    beforeEach(() => {
      db.getCollection.mockReturnValue({
        find: vi.fn().mockReturnValue([scheduledRoute, silentRoute]),
      });
      getArrivalTimes.mockResolvedValue([
        {
          tripUpdate: {
            // 12:20, after the 12:10 timetable entry of the silent route.
            stopTimeUpdate: [{ stopId: "MG1001", arrival: { time: Math.floor(Date.now() / 1000) + 1200 } }],
            trip: { routeId: "ROUTE1", tripId: "TRIP1" },
            vehicle: { id: "VH1" },
          },
        },
      ]);
      getVehiclesLocations.mockResolvedValue([mockVehicleEntity]);
      getTrips.mockResolvedValue([mockTrip]);
    });

    it("fills the silent route from the schedule while GPS is lost", async () => {
      isGpsLost.mockResolvedValue(true);

      const result = await stopArrivalService.getTimetableForStop(twoRouteStop);

      expect(result.map((a) => [a.route, a.scheduled])).toEqual([
        ["А02", true],
        ["А01", undefined],
      ]);
    });

    it("leaves the live board alone while GPS works", async () => {
      isGpsLost.mockResolvedValue(false);

      const result = await stopArrivalService.getTimetableForStop(twoRouteStop);

      expect(result.map((a) => a.route)).toEqual(["А01"]);
    });
  });

  it("falls back to the schedule when the arrivals feed itself fails", async () => {
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([scheduledRoute]),
    });
    getArrivalTimes.mockRejectedValue(new Error("trip_updates down"));
    getVehiclesLocations.mockResolvedValue([]);
    getTrips.mockResolvedValue([]);

    const result = await stopArrivalService.getTimetableForStop(stopWithSchedule);

    expect(result).toHaveLength(1);
    expect(result[0].scheduled).toBe(true);
    expect(metrics.captureException).toHaveBeenCalled();
    expect(metrics.count).toHaveBeenCalledWith(
      'stop_timetable.arrivals_unavailable', 1, { stop: "1001" },
    );
  });

  it("still reports the live feed as empty when the schedule fills in", async () => {
    db.getCollection.mockReturnValue({
      find: vi.fn().mockReturnValue([scheduledRoute]),
    });
    getArrivalTimes.mockResolvedValue([]);
    getVehiclesLocations.mockResolvedValue([]);
    getTrips.mockResolvedValue([]);

    await stopArrivalService.getTimetableForStop(stopWithSchedule);

    expect(metrics.count).toHaveBeenCalledWith(
      'stop_timetable.empty', 1, { stop: "1001" },
    );
    expect(metrics.distribution).toHaveBeenCalledWith(
      'stop_timetable.arrivals_count', 0, { stop: "1001" },
    );
    expect(metrics.distribution).toHaveBeenCalledWith(
      'stop_timetable.schedule_fallback', 1, { stop: "1001" },
    );
  });
});

describe("stopArrivalService.getTimetableForStop — metrics", () => {
  function freshArrivalEntity() {
    return {
      tripUpdate: {
        stopTimeUpdate: [{ stopId: "MG1001", arrival: { time: futureTimeSec } }],
        trip: { routeId: "ROUTE1", tripId: "TRIP1" },
        vehicle: { id: "VH1" },
      },
    };
  }

  function setupMocks(withArrivals) {
    const arrivals = withArrivals ? [freshArrivalEntity()] : [];
    db.getCollection.mockReturnValue({ find: vi.fn().mockReturnValue([mockRoute]) });
    getArrivalTimes.mockResolvedValue(arrivals);
    getVehiclesLocations.mockResolvedValue(withArrivals ? [mockVehicleEntity] : []);
    getTrips.mockResolvedValue(withArrivals ? [mockTrip] : []);
  }

  it("records request count and arrivals_count distribution", async () => {
    setupMocks(true);
    await stopArrivalService.getTimetableForStop(testStop);

    expect(metrics.count).toHaveBeenCalledWith(
      'stop_timetable.request', 1, { stop: "1001" },
    );
    expect(metrics.distribution).toHaveBeenCalledWith(
      'stop_timetable.arrivals_count', 1, { stop: "1001" },
    );
    expect(metrics.count).not.toHaveBeenCalledWith(
      'stop_timetable.empty', expect.anything(), expect.anything(),
    );
  });

  it("records stop_timetable.empty when result is empty", async () => {
    setupMocks(false);
    await stopArrivalService.getTimetableForStop(testStop);

    expect(metrics.count).toHaveBeenCalledWith(
      'stop_timetable.empty', 1, { stop: "1001" },
    );
    expect(metrics.distribution).toHaveBeenCalledWith(
      'stop_timetable.arrivals_count', 0, { stop: "1001" },
    );
  });
});

describe("stopArrivalService.getTimetableForStop — pulse signal", () => {
  const stopWithLocation = {
    ...testStop,
    location: { coordinates: [49.845, 24.023] },
  };

  function setupEmptyMocks() {
    db.getCollection.mockReturnValue({ find: vi.fn().mockReturnValue([]) });
    getArrivalTimes.mockResolvedValue([]);
    getVehiclesLocations.mockResolvedValue([]);
    getTrips.mockResolvedValue([]);
  }

  it("fires POST to /signal when env vars are set", async () => {
    vi.stubEnv("PULSE_WORKER_URL", "https://pulse.example.workers.dev");
    vi.stubEnv("PULSE_SIGNAL_SECRET", "secret123");
    const fetchMock = vi.fn().mockResolvedValue({});
    vi.stubGlobal("fetch", fetchMock);
    setupEmptyMocks();

    await stopArrivalService.getTimetableForStop(stopWithLocation);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://pulse.example.workers.dev/signal",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer secret123" }),
        body: JSON.stringify({ lat: 49.845, lng: 24.023, code: 1001 }),
      }),
    );
  });

  it("does not fire when PULSE_WORKER_URL is missing", async () => {
    vi.stubEnv("PULSE_WORKER_URL", "");
    vi.stubEnv("PULSE_SIGNAL_SECRET", "secret123");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    setupEmptyMocks();

    await stopArrivalService.getTimetableForStop(stopWithLocation);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not fire when stop has no coordinates", async () => {
    vi.stubEnv("PULSE_WORKER_URL", "https://pulse.example.workers.dev");
    vi.stubEnv("PULSE_SIGNAL_SECRET", "secret123");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    setupEmptyMocks();

    await stopArrivalService.getTimetableForStop(testStop); // no location

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("stopArrivalService.getTimetableForStop — empty room mute", () => {
  const stopWithLocation = {
    ...testStop,
    location: { coordinates: [49.845, 24.023] },
  };

  function setupEmptyMocks() {
    db.getCollection.mockReturnValue({ find: vi.fn().mockReturnValue([]) });
    getArrivalTimes.mockResolvedValue([]);
    getVehiclesLocations.mockResolvedValue([]);
    getTrips.mockResolvedValue([]);
  }

  function respondWithSubscribers(value) {
    return {
      headers: { get: (name) => (name === "X-Pulse-Subscribers" ? value : null) },
    };
  }

  beforeEach(() => {
    resetPulseMute();
    vi.stubEnv("PULSE_WORKER_URL", "https://pulse.example.workers.dev");
    vi.stubEnv("PULSE_SIGNAL_SECRET", "secret123");
    setupEmptyMocks();
  });

  it("stops posting after a pulse reaches nobody", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respondWithSubscribers("0"));
    vi.stubGlobal("fetch", fetchMock);

    await stopArrivalService.getTimetableForStop(stopWithLocation);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    await stopArrivalService.getTimetableForStop(stopWithLocation);
    await stopArrivalService.getTimetableForStop(stopWithLocation);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps posting while somebody is watching", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respondWithSubscribers("2"));
    vi.stubGlobal("fetch", fetchMock);

    await stopArrivalService.getTimetableForStop(stopWithLocation);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await stopArrivalService.getTimetableForStop(stopWithLocation);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("probes again once the mute window has passed", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respondWithSubscribers("0"));
    vi.stubGlobal("fetch", fetchMock);

    await stopArrivalService.getTimetableForStop(stopWithLocation);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    const realNow = Date.now;
    Date.now = () => realNow() + 31_000;
    try {
      await stopArrivalService.getTimetableForStop(stopWithLocation);
    } finally {
      Date.now = realNow;
    }

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not mute when the Worker reports no count at all", async () => {
    // A 429 from the Worker's rate limiter carries no fan-out header. Muting on
    // that would let a throttled minute silence the pulse for the next one.
    const fetchMock = vi.fn().mockResolvedValue(respondWithSubscribers(null));
    vi.stubGlobal("fetch", fetchMock);

    await stopArrivalService.getTimetableForStop(stopWithLocation);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await stopArrivalService.getTimetableForStop(stopWithLocation);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("stopArrivalService feed entities", () => {
  it("leaves the feed's stopTimeUpdate arrays intact for the next reader", async () => {
    // microgizService hands the same entities back as its stale fallback, so a
    // second request reading a feed the first one rewrote must still work.
    db.getCollection.mockReturnValue({ find: vi.fn().mockReturnValue([mockRoute]) });
    const entity = {
      tripUpdate: {
        stopTimeUpdate: [
          { stopId: "OTHER", arrival: { time: futureTimeSec - 60 } },
          { stopId: "MG1001", arrival: { time: futureTimeSec } },
        ],
        trip: { routeId: "ROUTE1", tripId: "TRIP1" },
        vehicle: { id: "VH1" },
      },
    };
    getArrivalTimes.mockResolvedValue([entity]);
    getVehiclesLocations.mockResolvedValue([mockVehicleEntity]);
    getTrips.mockResolvedValue([mockTrip]);

    const first = await stopArrivalService.getTimetableForStop(testStop, { skipPulse: true });
    expect(Array.isArray(entity.tripUpdate.stopTimeUpdate)).toBe(true);
    expect(entity.tripUpdate.stopTimeUpdate).toHaveLength(2);

    const second = await stopArrivalService.getTimetableForStop(testStop, { skipPulse: true });
    expect(second).toHaveLength(1);
    expect(second[0].arrival_time).toBe(first[0].arrival_time);
  });

  it("skips trip updates that carry no vehicle descriptor instead of throwing", async () => {
    db.getCollection.mockReturnValue({ find: vi.fn().mockReturnValue([mockRoute]) });
    getArrivalTimes.mockResolvedValue([
      {
        tripUpdate: {
          stopTimeUpdate: [{ stopId: "MG1001", arrival: { time: futureTimeSec } }],
          trip: { routeId: "ROUTE1", tripId: "TRIP1" },
          vehicle: null,
        },
      },
    ]);
    getVehiclesLocations.mockResolvedValue([]);
    getTrips.mockResolvedValue([mockTrip]);

    const result = await stopArrivalService.getTimetableForStop(testStop, { skipPulse: true });
    expect(result).toHaveLength(1);
  });
});
