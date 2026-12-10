import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildRailGtfs, zipFiles } from "../../services/railGtfs.js";

const DATA = {
  generated_at: "2026-12-10T22:45:22.081Z",
  stations: [
    { id: 3740, name: "Львів-Головний", halt: false, lat: 49.839839, lng: 23.9940599 },
    { id: 3838, name: "Підзамче", halt: false, lat: 49.85, lng: 24.04 },
  ],
  trains: [
    {
      id: 1,
      number: "6063",
      route: "Ходорів – Львів-Приміський",
      days: "крім сб.",
      from: "2026-12-01",
      to: "2026-12-31",
      stops: [
        { station: 3838, arrival: "07:09", departure: "07:10" },
        { station: 3740, arrival: "07:20", departure: null },
      ],
    },
    {
      id: 2,
      number: "826",
      route: "Львів-Головний – Хмельницький",
      days: "щоденно",
      from: "2026-12-01",
      to: "2026-12-31",
      stops: [
        { station: 3740, arrival: null, departure: "23:55" },
        { station: 3838, arrival: "00:04", departure: "00:05" },
      ],
    },
    {
      id: 3,
      number: "9001",
      route: "Львів – Самбір",
      days: "за вказівкою",
      from: "2026-12-01",
      to: "2026-12-31",
      stops: [{ station: 3740, arrival: null, departure: "10:00" }],
    },
  ],
};

const rows = (csv) => csv.trim().split("\n").map((l) => l.split(","));

describe("buildRailGtfs", () => {
  it("turns the timetable into a GTFS feed: rail routes, one trip and calendar per train", () => {
    const files = buildRailGtfs(DATA, []);
    expect(rows(files["stops.txt"])).toEqual([
      ["stop_id", "stop_name", "stop_lat", "stop_lon"],
      ["3740", "Львів-Головний", "49.839839", "23.9940599"],
      ["3838", "Підзамче", "49.85", "24.04"],
    ]);
    expect(files["routes.txt"]).toContain("Ходорів – Львів-Приміський,2");
    expect(files["trips.txt"]).toContain("t1,6063,Львів-Приміський");
    expect(rows(files["calendar.txt"])[1]).toEqual(["t1", "1", "1", "1", "1", "1", "0", "1", "20261201", "20261231"]);
    expect(rows(files["stop_times.txt"]).slice(1, 3)).toEqual([
      ["t1", "07:09:00", "07:10:00", "3838", "1"],
      ["t1", "07:20:00", "07:20:00", "3740", "2"],
    ]);
  });

  it("counts a time after midnight past 24:00, as GTFS wants", () => {
    expect(buildRailGtfs(DATA, [])["stop_times.txt"]).toContain("t2,24:04:00,24:05:00,3838,2");
  });

  it("leaves out trains the railway runs only on order, and those with one city stop a planner cannot ride", () => {
    const oneStop = { ...DATA.trains[0], id: 4, number: "6001", stops: [DATA.trains[0].stops[0]] };
    const trips = buildRailGtfs({ ...DATA, trains: [...DATA.trains, oneStop] }, [])["trips.txt"];
    expect(trips).not.toContain("9001");
    expect(trips).not.toContain("6001");
  });

  it("removes the running days of a cancellation and adds announced extra trains", () => {
    const files = buildRailGtfs(DATA, [
      { id: "works", kind: "cancelled", reason: "Ремонт", since: "2026-12-11", until: "2026-12-13", trains: ["6063"], train: null },
      {
        id: "extra",
        kind: "added",
        reason: "Свята",
        since: "2026-12-24",
        until: "2026-12-26",
        trains: [],
        train: { number: "6099", route: "Львів – Брюховичі", days: "щоденно", stops: [{ station: 3838, arrival: null, departure: "12:00" }, { station: 3740, arrival: "12:10", departure: null }] },
      },
    ]);
    // 2026-12-12 is a Saturday, when 6063 does not run anyway.
    expect(rows(files["calendar_dates.txt"]).slice(1)).toEqual([
      ["t1", "20261211", "2"],
      ["t1", "20261213", "2"],
    ]);
    expect(files["trips.txt"]).toContain("extra,6099,Брюховичі");
    expect(files["calendar.txt"]).toContain("extra,1,1,1,1,1,1,1,20261224,20261226");
  });
});

describe("zipFiles", () => {
  it("writes a zip that unzip reads back", () => {
    const dir = mkdtempSync(join(tmpdir(), "rail-gtfs-"));
    const file = join(dir, "feed.zip");
    writeFileSync(file, zipFiles({ "agency.txt": "agency_name\nЛьвівська залізниця\n", "b.txt": "x\n".repeat(500) }));
    expect(execFileSync("unzip", ["-p", file, "agency.txt"], { encoding: "utf8" })).toBe("agency_name\nЛьвівська залізниця\n");
    expect(execFileSync("unzip", ["-p", file, "b.txt"], { encoding: "utf8" })).toBe("x\n".repeat(500));
  });
});
