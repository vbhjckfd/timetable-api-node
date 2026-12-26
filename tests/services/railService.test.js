import { describe, expect, it } from "vitest";
import { keepClosestRailStation, parseRailOverrides, railStationNear, railChanges, runsOn, stationChanges, stationHasTrains, stationTimetable, trainTimetable } from "../../services/railService.js";

// 2026-12-11 is a Friday, 2026-12-13 a Sunday.
describe("runsOn", () => {
  it("runs every day on «щоденно»", () => {
    expect(runsOn("щоденно", "2026-12-13")).toBe(true);
  });

  it("skips the days listed after «крім»", () => {
    expect(runsOn("крім нд.", "2026-12-13")).toBe(false);
    expect(runsOn("крім нд.", "2026-12-11")).toBe(true);
    expect(runsOn("крім чт., сб.", "2026-12-12")).toBe(false);
    expect(runsOn("крім чт., сб.", "2026-12-11")).toBe(true);
  });

  it("runs only on the days listed after «по»", () => {
    expect(runsOn("по пт., сб., нд.", "2026-12-11")).toBe(true);
    expect(runsOn("по пт., сб., нд.", "2026-12-14")).toBe(false);
  });

  it("never counts a train run «за вказівкою» (on order) as a regular one", () => {
    expect(runsOn("за вказівкою", "2026-12-11")).toBe(false);
  });

  it("throws on wording it cannot read, so the import fails rather than guessing", () => {
    expect(() => runsOn("по парних", "2026-12-11")).toThrow(/по парних/);
  });
});

const data = {
  generated_at: "2026-12-10T00:00:00Z",
  stations: [
    { id: 5001, name: "Львів-Приміський", halt: false, lat: 49.836, lng: 23.995 },
    { id: 3851, name: "Персенківка", halt: false, lat: 49.81, lng: 24.03 },
    { id: 4000, name: "Сихів", halt: false, lat: 49.787, lng: 24.074 },
  ],
  trains: [
    {
      id: 1, number: "6063", route: "Ходорів – Львів-Приміський", days: "щоденно", from: "2026-11-06", to: "2027-12-12",
      stops: [
        { station: 3851, arrival: "07:23", departure: "07:25" },
        { station: 5001, arrival: "07:45", departure: null },
      ],
    },
    {
      id: 2, number: "6062", route: "Львів-Приміський – Ходорів", days: "крім сб.", from: "2026-11-06", to: "2027-12-12",
      stops: [
        { station: 5001, arrival: null, departure: "06:50" },
        { station: 3851, arrival: "07:02", departure: "07:04" },
        { station: 4000, arrival: "07:15", departure: "07:16" },
      ],
    },
    // Valid from next year only.
    { id: 3, number: "6099", route: "Сихів – Ходорів", days: "щоденно", from: "2027-01-01", to: "2027-12-12",
      stops: [{ station: 3851, arrival: "08:00", departure: "08:01" }, { station: 4000, arrival: "08:12", departure: "08:13" }] },
  ],
};

describe("stationHasTrains", () => {
  const only = (train) => ({ ...data, trains: [{ ...data.trains[0], ...train }] });

  it("counts trains one can board there, today or later", () => {
    expect(stationHasTrains(3851, "2026-12-11", data, [])).toBe(true);
    // Its last call: nothing to board.
    expect(stationHasTrains(5001, "2026-12-11", only({}), [])).toBe(false);
    expect(stationHasTrains(3851, "2026-12-11", only({ from: "2027-06-01" }), [])).toBe(true);
  });

  it("does not count a timetable that has ended, nor trains run on order only", () => {
    expect(stationHasTrains(3851, "2026-12-25", only({ to: "2026-12-25" }), [])).toBe(true);
    expect(stationHasTrains(3851, "2026-12-26", only({ to: "2026-12-25" }), [])).toBe(false);
    expect(stationHasTrains(3851, "2026-12-11", only({ days: "за вказівкою" }), [])).toBe(false);
  });

  it("counts an announced extra train until it ends", () => {
    const extra = parseRailOverrides([{ id: "x", kind: "added", reason: "Свята", since: "2026-12-20", until: "2026-12-31", train: { number: "1", route: "А – Б", stops: data.trains[0].stops } }]);
    expect(stationHasTrains(3851, "2026-12-11", { ...data, trains: [] }, extra)).toBe(true);
    expect(stationHasTrains(3851, "2027-01-01", { ...data, trains: [] }, extra)).toBe(false);
  });
});

describe("stationTimetable", () => {
  it("lists the trains calling on a date in time order, each with its calls in the city", () => {
    const t = stationTimetable(3851, "2026-12-11", data, []);
    expect(t.station).toMatchObject({ id: 3851, name: "Персенківка" });
    expect(t.calls.map((c) => c.number)).toEqual(["6062", "6063"]);
    expect(t.calls[1]).toEqual({
      number: "6063",
      route: "Ходорів – Львів-Приміський",
      days: "щоденно",
      arrival: "07:23",
      departure: "07:25",
      stops: [
        { id: 3851, name: "Персенківка", arrival: "07:23", departure: "07:25" },
        { id: 5001, name: "Львів-Приміський", arrival: "07:45", departure: null },
      ],
      change: null,
    });
  });

  it("leaves out a train with no later call here: nobody boards it for a ride in the city", () => {
    // 6063 ends at Приміський; Сихів is 6062's last call in the city.
    expect(stationTimetable(5001, "2026-12-11", data, []).calls.map((c) => c.number)).toEqual(["6062"]);
    expect(stationTimetable(4000, "2026-12-11", data, []).calls).toEqual([]);
  });

  it("leaves out a train on its days off and outside its dates", () => {
    // 2026-12-12 is a Saturday: 6062 runs «крім сб.».
    expect(stationTimetable(3851, "2026-12-12", data, []).calls.map((c) => c.number)).toEqual(["6063"]);
    expect(stationTimetable(3851, "2027-01-04", data, []).calls.map((c) => c.number)).toEqual(["6062", "6063", "6099"]);
  });

  it("drops a train an announced cancellation covers, only on its dates", () => {
    const overrides = parseRailOverrides([
      { id: "6063-off", kind: "cancelled", reason: "Ремонт колії", since: "2026-12-11", until: "2026-12-11", trains: ["6063"] },
    ]);
    expect(stationTimetable(3851, "2026-12-11", data, overrides).calls.map((c) => c.number)).toEqual(["6062"]);
    expect(stationTimetable(3851, "2026-12-13", data, overrides).calls.map((c) => c.number)).toEqual(["6062", "6063"]);
  });

  it("adds an announced extra train, marked with its change", () => {
    const overrides = parseRailOverrides([
      {
        id: "brukhovychi-extra", kind: "added", reason: "Додатковий поїзд", since: "2026-12-01", until: null,
        train: { number: "6031", route: "Сихів – Персенківка", days: "щоденно",
          stops: [{ station: 4000, arrival: null, departure: "06:00" }, { station: 3851, arrival: "06:10", departure: null }] },
      },
    ]);
    const [extra] = stationTimetable(4000, "2026-12-11", data, overrides).calls;
    expect(extra).toMatchObject({ number: "6031", arrival: null, departure: "06:00", change: "brukhovychi-extra" });
    expect(extra.stops[0]).toEqual({ id: 4000, name: "Сихів", arrival: null, departure: "06:00" });
  });

  it("returns null for a station it does not know", () => {
    expect(stationTimetable(9999, "2026-12-11", data, [])).toBeNull();
  });
});

describe("parseRailOverrides", () => {
  it("throws on a cancellation that names no train, or an entry that ends before it starts", () => {
    expect(() => parseRailOverrides([{ id: "x", kind: "cancelled", reason: "r", since: "2026-12-11", trains: [] }])).toThrow(/x/);
    expect(() =>
      parseRailOverrides([{ id: "y", kind: "cancelled", reason: "r", since: "2026-12-11", until: "2026-12-10", trains: ["6063"] }]),
    ).toThrow(/y/);
  });
});

describe("railChanges", () => {
  const overrides = parseRailOverrides([
    { id: "now", kind: "cancelled", reason: "r", since: "2026-12-01", until: "2026-12-20", trains: ["6063"] },
    { id: "later", kind: "cancelled", reason: "r", since: "2027-01-05", until: null, trains: ["6062"] },
    { id: "past", kind: "cancelled", reason: "r", since: "2026-11-01", until: "2026-11-30", trains: ["6062"] },
  ]);

  it("lists the changes in force on a date, and with upcoming those announced for later", () => {
    expect(railChanges("2026-12-11", { upcoming: false }, overrides).map((o) => o.id)).toEqual(["now"]);
    expect(railChanges("2026-12-11", { upcoming: true }, overrides).map((o) => o.id)).toEqual(["now", "later"]);
  });
});

describe("stationChanges", () => {
  const overrides = parseRailOverrides([
    { id: "6063-off", kind: "cancelled", reason: "r", since: "2026-12-01", until: null, trains: ["6063"] },
    { id: "6062-off", kind: "cancelled", reason: "r", since: "2026-12-01", until: null, trains: ["6062"] },
    {
      id: "extra", kind: "added", reason: "r", since: "2026-12-01", until: null,
      train: { number: "6031", route: "Сихів – Персенківка", days: "щоденно",
        stops: [{ station: 4000, arrival: null, departure: "06:00" }, { station: 3851, arrival: "06:10", departure: null }] },
    },
  ]);

  it("keeps only the changes to trains one boards at the station", () => {
    // 6063 ends at Приміський and 6062 at Сихів: nobody boards them there.
    expect(stationChanges(5001, "2026-12-11", data, overrides).map((o) => o.id)).toEqual(["6062-off"]);
    expect(stationChanges(4000, "2026-12-11", data, overrides).map((o) => o.id)).toEqual(["extra"]);
  });
});

describe("trainTimetable", () => {
  it("gives a train's runs valid on a date with its calls in the city, and whether it runs that day", () => {
    const t = trainTimetable("6062", "2026-12-12", data, []);
    expect(t.number).toBe("6062");
    expect(t.runs).toEqual([
      {
        route: "Львів-Приміський – Ходорів",
        days: "крім сб.",
        from: "2026-11-06",
        to: "2027-12-12",
        today: false,
        stops: [
          { id: 5001, name: "Львів-Приміський", arrival: null, departure: "06:50" },
          { id: 3851, name: "Персенківка", arrival: "07:02", departure: "07:04" },
          { id: 4000, name: "Сихів", arrival: "07:15", departure: "07:16" },
        ],
        change: null,
      },
    ]);
    expect(trainTimetable("6062", "2026-12-11", data, []).runs[0].today).toBe(true);
  });

  it("has no runs before its timetable starts, and is null for a number it does not know", () => {
    expect(trainTimetable("6099", "2026-12-11", data, []).runs).toEqual([]);
    expect(trainTimetable("1234", "2026-12-11", data, [])).toBeNull();
  });

  it("marks a run off on the dates an announced cancellation covers, with the change", () => {
    const overrides = parseRailOverrides([
      { id: "6063-off", kind: "cancelled", reason: "Ремонт колії", since: "2026-12-11", until: "2026-12-11", trains: ["6063"] },
    ]);
    const off = trainTimetable("6063", "2026-12-11", data, overrides);
    expect(off.runs[0].today).toBe(false);
    expect(off.changes.map((c) => c.id)).toEqual(["6063-off"]);
    expect(trainTimetable("6063", "2026-12-13", data, overrides).runs[0].today).toBe(true);
  });

  it("knows an announced extra train", () => {
    const overrides = parseRailOverrides([
      {
        id: "extra", kind: "added", reason: "Додатковий поїзд", since: "2026-12-01", until: null,
        train: { number: "6031", route: "Сихів – Персенківка", days: "щоденно",
          stops: [{ station: 4000, arrival: null, departure: "06:00" }, { station: 3851, arrival: "06:10", departure: null }] },
      },
    ]);
    const t = trainTimetable("6031", "2026-12-11", data, overrides);
    expect(t.runs).toHaveLength(1);
    expect(t.runs[0]).toMatchObject({ today: true, change: "extra", from: "2026-12-01", to: null });
    expect(t.changes.map((c) => c.id)).toEqual(["extra"]);
  });
});

describe("railStationNear", () => {
  const stations = [
    { id: 1, name: "Підзамче", halt: false, lat: 49.8506, lng: 24.0442 },
    { id: 2, name: "Сихів", halt: true, lat: 49.8000, lng: 24.0500 },
  ];

  it("names the station a stop is within a short walk of, with the distance", () => {
    // ~150 m north of Підзамче.
    expect(railStationNear(49.85195, 24.0442, stations)).toEqual({ id: 1, name: "Підзамче", distance: 150 });
  });

  it("reaches a station about seven minutes away, as Приміський вокзал stop is from Львів-Приміський", () => {
    // ~420 m north of Підзамче.
    expect(railStationNear(49.85438, 24.0442, stations)).toEqual({ id: 1, name: "Підзамче", distance: 420 });
  });

  it("gives nothing past a seven-minute walk", () => {
    // ~500 m north of Підзамче.
    expect(railStationNear(49.8551, 24.0442, stations)).toBeNull();
  });
});

describe("keepClosestRailStation", () => {
  it("leaves each station only on the stop closest to it", () => {
    const p = (distance) => ({ id: 1, name: "Підзамче", distance });
    const h = { id: 2, name: "Львів-Головний", distance: 70 };
    const stops = [
      { code: 1, rail_station: p(162) },
      { code: 2, rail_station: p(289) },
      { code: 3, rail_station: null },
      { code: 4, rail_station: h },
    ];
    expect(keepClosestRailStation(stops).map((s) => s.rail_station)).toEqual([p(162), null, null, h]);
  });
});
