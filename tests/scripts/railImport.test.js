import { describe, expect, it } from "vitest";
import { buildRail, parseStationPage } from "../../scripts/railImport.js";

// Rows as ElTrain (swrailway.gov.ua/timetable/eltrain/?sid=N) serves them,
// whitespace squeezed. The first is the station header, which is not a train.
const page = (...rows) => `<html><body><table>
<tr class="onx" height=20><td colspan=5 style="background-color:#BFFFBF"><b>ст. Персенківка</b>&nbsp;</td><td colspan=2>Термін дії</td></tr>
${rows.join("\n")}
</table></body></html>`;

const DAILY = `<tr class="on" style="CURSOR:pointer;" height=20> <td><a class=et title='' href=".?tid=31040">6063</a> </td><td> </td> <td>щоденно <img src=/img/fiveday.gif style="cursor: help" title="з 2026-11-06 по 2027-12-12"></td> <td>Ходорів – Львів-Приміський</td> <td>07:23</td> <td>07:25</td> <td>2026-11-06</td><td>2027-12-12</td> </tr>`;
const ORIGIN_WITH_NOTICE = `<tr class="on" style="CURSOR:pointer;" height=20> <td><a class=et title='' href=".?tid=30054">826</a> <font color=red title='є актуальні повідомленя'><sup><b>1</b></sup></font> </td><td> </td> <td>крім вт., ср. <img src=/img/fiveday.gif style="cursor: help" title="з 2026-06-28 по 2026-12-16"></td> <td>Львів-Головний – Хмельницький</td> <td>–</td> <td>07:00</td> <td>2026-06-28</td><td>2026-12-16</td> </tr>`;
const TERMINUS = `<tr class="on" style="CURSOR:pointer;" height=20> <td><a class=et title='' href=".?tid=31023">6102</a> </td><td> </td> <td>крім нд. <img src=/img/fiveday.gif style="cursor: help" title="з 2026-11-06 по 2027-12-12"></td> <td>Мостиська-2 – Львів-Приміський</td> <td>07:00</td> <td>–</td> <td>2026-11-06</td><td>2027-12-12</td> </tr>`;

describe("parseStationPage", () => {
  it("reads each train row: number, ElTrain id, days, route, times, validity", () => {
    expect(parseStationPage(page(DAILY))).toEqual([
      {
        tid: 31040,
        number: "6063",
        days: "щоденно",
        route: "Ходорів – Львів-Приміський",
        arrival: "07:23",
        departure: "07:25",
        from: "2026-11-06",
        to: "2027-12-12",
      },
    ]);
  });

  it("reads a dash as no time: no arrival where the train starts, no departure where it ends", () => {
    const [origin, terminus] = parseStationPage(page(ORIGIN_WITH_NOTICE, TERMINUS));
    expect(origin).toMatchObject({ tid: 30054, number: "826", days: "крім вт., ср.", arrival: null, departure: "07:00" });
    expect(terminus).toMatchObject({ tid: 31023, number: "6102", arrival: "07:00", departure: null });
  });

  it("throws on a page with no timetable table, so a layout change fails the import instead of emptying it", () => {
    expect(() => parseStationPage("<html>Сервіс тимчасово недоступний</html>")).toThrow(/ст\./);
  });

  it("returns no rows for a station header with no trains", () => {
    expect(parseStationPage(page())).toEqual([]);
  });
});

const row = (over) => ({
  tid: 1, number: "6001", days: "щоденно", route: "Львів – Стрий",
  arrival: "07:00", departure: "07:01", from: "2026-11-06", to: "2027-12-12", ...over,
});

describe("buildRail", () => {
  const stations = [
    { sid: 5001, name: "Львів-Приміський", halt: false, lat: 49.836, lng: 23.995 },
    { sid: 3851, name: "Персенківка", halt: false, lat: 49.81, lng: 24.03 },
  ];

  it("joins a train's rows at each station into its calls, in the order it makes them", () => {
    const rail = buildRail(stations, {
      3851: [row({ tid: 7, arrival: "07:23", departure: "07:25" })],
      5001: [row({ tid: 7, arrival: null, departure: "07:10" })],
    });
    expect(rail.stations).toEqual([
      { id: 5001, name: "Львів-Приміський", halt: false, lat: 49.836, lng: 23.995 },
      { id: 3851, name: "Персенківка", halt: false, lat: 49.81, lng: 24.03 },
    ]);
    expect(rail.trains).toEqual([
      {
        id: 7, number: "6001", route: "Львів – Стрий", days: "щоденно", from: "2026-11-06", to: "2027-12-12",
        stops: [
          { station: 5001, arrival: null, departure: "07:10" },
          { station: 3851, arrival: "07:23", departure: "07:25" },
        ],
      },
    ]);
  });

  it("keeps calls in order across midnight", () => {
    const { trains } = buildRail(stations, {
      5001: [row({ arrival: "23:50", departure: "23:55" })],
      3851: [row({ arrival: "00:05", departure: "00:06" })],
    });
    expect(trains[0].stops.map((s) => s.station)).toEqual([5001, 3851]);
  });

  it("drops a train that calls at one station only: it is no ride inside the city", () => {
    const { trains } = buildRail(stations, {
      5001: [row({ tid: 7, arrival: null, departure: "07:10" }), row({ tid: 8, arrival: "08:00", departure: null })],
      3851: [row({ tid: 7, arrival: "07:23", departure: "07:25" })],
    });
    expect(trains.map((t) => t.id)).toEqual([7]);
  });

  it("keeps whether a stop is a halt (з.п.)", () => {
    const { stations: [halt] } = buildRail([{ sid: 3986, name: "Рясне", halt: true, lat: 49.87, lng: 23.95 }], {});
    expect(halt.halt).toBe(true);
  });

  it("throws on running days it cannot read", () => {
    expect(() => buildRail(stations, { 5001: [row({ days: "по парних" })] })).toThrow(/по парних/);
  });
});
