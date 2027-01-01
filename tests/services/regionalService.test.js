import { describe, expect, it } from "vitest";
import { buildRegionalTimetable, regionalDepartures, regionalRouteNumber } from "../../services/regionalService.js";

const MATCHES = [
  { stop_id: "S", stop_name: "Львів АС - 2 (02132)", code: 601, name: "Автостанція №2", meters: 182, kind: "station" },
  { stop_id: "K", stop_name: "Львів АС - 2 (вул. Липинського) (00801)", code: 601, name: "Автостанція №2", meters: 6, kind: "pole" },
  { stop_id: "B", stop_name: "Львів (Бази) (00159)", code: 103, name: "Азов-Галичина", meters: 4, kind: "pole", shapes: ["west"] },
  { stop_id: "B", stop_name: "Львів (Бази) (00159)", code: 107, name: "Азов-Галичина", meters: 77, kind: "pole", shapes: ["east"] },
];

const call = (trip_id, stop_sequence, stop_id, departure_time) => ({ trip_id, stop_sequence, stop_id, departure_time, arrival_time: departure_time });
const trip = (trip_id, over = {}) => ({ trip_id, route_id: "1", service_id: "daily", shape_id: "west", trip_headsign: "Радехів АС (02801)", ...over });
const calendar = (service_id, days) => {
  const names = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  return { service_id, start_date: "20270101", end_date: "20270630", ...Object.fromEntries(names.map((n, i) => [n, days[i]])) };
};

const build = ({ trips, calls, dates = [] }) =>
  buildRegionalTimetable(
    {
      "agency.txt": [{ agency_id: "10", agency_name: "Успіх БМ" }],
      "routes.txt": [{ route_id: "1", agency_id: "10", route_short_name: "681", route_long_name: "Львів АС-2 - Радехів АС" }],
      "trips.txt": trips,
      "stop_times.txt": calls,
      "calendar.txt": [calendar("daily", "1111111"), calendar("weekdays", "1111100")],
      "calendar_dates.txt": dates,
    },
    MATCHES,
  );

const MONDAY = "2027-01-11";
const SATURDAY = "2027-01-16";
const at = (data, code, date = MONDAY) => regionalDepartures(code, date, data, MATCHES);

describe("regionalDepartures", () => {
  it("lists the day's buses at a lad stop, in time order, with where to board", () => {
    const data = build({
      trips: [trip("t1"), trip("t2")],
      calls: [call("t1", 1, "K", "14:05:00"), call("t1", 2, "X", "15:00:00"), call("t2", 1, "K", "06:30:00"), call("t2", 2, "X", "07:00:00")],
    });
    const departures = at(data, 601);
    expect(departures.map((d) => d.time)).toEqual(["06:30", "14:05"]);
    expect(departures[0]).toEqual({
      time: "06:30",
      route: "681",
      route_id: "1",
      route_name: "Львів АС-2 - Радехів АС",
      headsign: "Радехів АС",
      carrier: "Успіх БМ",
      trip_id: "t2",
      boarding: { kind: "pole", name: "Львів АС - 2 (вул. Липинського)", meters: 6 },
    });
  });

  it("leaves out a bus that ends its run at the stop", () => {
    const data = build({ trips: [trip("t1")], calls: [call("t1", 1, "X", "06:00:00"), call("t1", 2, "K", "07:00:00")] });
    expect(at(data, 601)).toEqual([]);
  });

  it("follows the calendar and its exceptions", () => {
    const data = build({
      trips: [trip("t1", { service_id: "weekdays" })],
      calls: [call("t1", 1, "K", "06:30:00"), call("t1", 2, "X", "07:00:00")],
      dates: [
        { service_id: "weekdays", date: "20270112", exception_type: "2" },
        { service_id: "weekdays", date: "20270117", exception_type: "1" },
      ],
    });
    expect(at(data, 601, MONDAY)).toHaveLength(1);
    expect(at(data, 601, SATURDAY)).toEqual([]);
    expect(at(data, 601, "2027-01-12")).toEqual([]);
    expect(at(data, 601, "2027-01-17")).toHaveLength(1);
    expect(at(data, 601, "2027-07-05")).toEqual([]);
  });

  it("puts a call past midnight on the next calendar day", () => {
    const data = build({
      trips: [trip("t1", { service_id: "weekdays" })],
      calls: [call("t1", 1, "X", "23:50:00"), call("t1", 2, "K", "24:10:00"), call("t1", 3, "Y", "25:00:00")],
    });
    expect(at(data, 601, MONDAY)).toEqual([]); // Sunday's service does not run
    expect(at(data, 601, SATURDAY).map((d) => d.time)).toEqual(["00:10"]); // Friday's does
  });

  it("sends each direction of a shared regional stop to its own pole", () => {
    const data = build({
      trips: [trip("w"), trip("e", { shape_id: "east" })],
      calls: [call("w", 1, "B", "08:00:00"), call("w", 2, "X", "09:00:00"), call("e", 1, "B", "08:20:00"), call("e", 2, "X", "09:00:00")],
    });
    expect(at(data, 103).map((d) => d.trip_id)).toEqual(["w"]);
    expect(at(data, 107).map((d) => d.trip_id)).toEqual(["e"]);
  });

  it("shows a bus that leaves the station and then calls at the pole once, at the pole", () => {
    const data = build({ trips: [trip("t1")], calls: [call("t1", 1, "S", "10:00:00"), call("t1", 2, "K", "10:03:00"), call("t1", 3, "X", "11:00:00")] });
    expect(at(data, 601)).toMatchObject([{ time: "10:03", boarding: { kind: "pole" } }]);
  });

  it("shows once a run the feed lists twice", () => {
    const calls = (id) => [call(id, 1, "K", "06:30:00"), call(id, 2, "X", "07:00:00")];
    const data = build({ trips: [trip("t1"), trip("t2")], calls: [...calls("t1"), ...calls("t2")] });
    expect(at(data, 601)).toHaveLength(1);
  });

  it("answers null without a timetable, which is not the same as no buses", () => {
    expect(regionalDepartures(601, MONDAY, null, MATCHES)).toBeNull();
  });
});

describe("regionalRouteNumber", () => {
  it("knows every route of the feed, also those that call at no lad stop", () => {
    const data = build({ trips: [trip("t1")], calls: [call("t1", 1, "X", "06:00:00"), call("t1", 2, "Y", "07:00:00")] });
    expect(regionalRouteNumber("1", data)).toBe("681");
    expect(regionalRouteNumber("2", data)).toBeUndefined();
    expect(regionalRouteNumber("1", null)).toBeUndefined();
  });
});
