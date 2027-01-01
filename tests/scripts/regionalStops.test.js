import { describe, expect, it } from "vitest";
import { headings, mainHeadings, matchRegionalStops } from "../../scripts/regionalStops.js";

// A straight west-east street at Lviv's latitude: 0.001° is about 72 m of
// longitude and 111 m of latitude.
const at = (eastM, northM) => [49.84 + northM / 111_300, 24 + eastM / 71_800];
const EAST = 90;
const WEST = 270;

const pole = (code, name, [lat, lng], ...hs) => ({ code, name, lat, lng, headings: hs });
const regional = (id, name, [lat, lng], shapes) => ({ id, name, lat, lng, shapes: new Map(Object.entries(shapes)) });

describe("matchRegionalStops", () => {
  // As at Азов-Галичина: the regional point lies 4 m from the pole across the street.
  it("takes the pole for the bus's direction, not the nearer one across the street", () => {
    const city = [pole(103, "Азов-Галичина", at(0, 0), WEST), pole(107, "Азов-Галичина", at(70, -15), EAST)];
    const { matches } = matchRegionalStops(city, [regional("r1", "Львів (Бази)", at(4, 0), { a: EAST })]);
    expect(matches).toMatchObject([{ stop_id: "r1", code: 107, kind: "pole" }]);
    expect(matches[0]).not.toHaveProperty("shapes");
  });

  it("splits a regional stop that serves both directions, naming the shapes of each", () => {
    const city = [pole(103, "Азов-Галичина", at(0, 0), WEST), pole(107, "Азов-Галичина", at(70, -15), EAST)];
    const { matches } = matchRegionalStops(city, [regional("r1", "Львів (Бази)", at(4, 0), { a: EAST, b: WEST, c: 85 })]);
    expect(matches).toMatchObject([
      { code: 103, shapes: ["b"] },
      { code: 107, shapes: ["a", "c"] },
    ]);
  });

  it("lists a bus station at each pole named for a station, whatever the direction", () => {
    const city = [
      pole(591, "Автостанція №2", at(57, 0), WEST),
      pole(605, "Автостанція №2", at(140, 0), EAST),
      pole(590, "Радіоринок", at(100, 0), EAST),
      pole(587, "Автостанція №2", at(230, 0), EAST),
    ];
    const { matches } = matchRegionalStops(city, [regional("s", "Львів АС - 2 (02132)", at(0, 0), { a: EAST })]);
    expect(matches).toMatchObject([
      { code: 591, kind: "station", meters: 57 },
      { code: 605, kind: "station" },
    ]);
  });

  it("uses every pole near a station when none is named for one", () => {
    const city = [pole(170, "Будинок меблів", at(190, 0), WEST)];
    const { matches } = matchRegionalStops(city, [regional("s", "Львів АС - 3 (02146)", at(0, 0), { a: EAST })]);
    expect(matches).toMatchObject([{ code: 170, kind: "station" }]);
  });

  it("treats a kerbside stop by a station as that one pole", () => {
    const city = [pole(601, "Автостанція №2", at(6, 0), WEST), pole(605, "Автостанція №2", at(68, 0), EAST)];
    const { matches } = matchRegionalStops(city, [regional("k", "Львів АС - 2 (вул. Липинського)", at(0, 0), { a: WEST })]);
    expect(matches).toMatchObject([{ code: 601, kind: "pole" }]);
  });

  // As at the railway station, where two poles stand within 16 m of the buses.
  it("does not split a bus station's routes between its kerbside poles", () => {
    const city = [pole(191, "Залізничний вокзал", at(3, 0), WEST), pole(117, "Залізничний вокзал", at(16, 0), EAST)];
    const { matches } = matchRegionalStops(city, [regional("s", "Львів Автовокзал Двірцевий", at(0, 0), { a: EAST, b: WEST })]);
    expect(matches.map((m) => [m.code, m.kind, m.shapes])).toEqual([[117, "station", undefined], [191, "station", undefined]]);
  });

  it("reports a stop near the city network with no pole for its direction, and ignores the rest of the oblast", () => {
    const city = [pole(1, "Садова", at(0, 0), WEST), pole(2, "Далека", at(140, 0), EAST)];
    const { matches, unmatched } = matchRegionalStops(city, [
      regional("near", "В. Грибовичі", at(10, 0), { a: EAST }),
      regional("far", "Стебник АС", at(50_000, 0), { a: EAST }),
    ]);
    expect(matches).toEqual([]);
    expect(unmatched).toMatchObject([{ stop_id: "near", shapes: ["a"], nearest: 1, meters: 10 }]);
  });
});

describe("headings", () => {
  it("reads the direction of travel at each stop from the shape", () => {
    const shape = [at(0, 0), at(500, 0), at(500, 500)];
    const [a, b] = headings([at(100, 5), at(505, 300)], shape);
    expect(a).toBeCloseTo(90, 0);
    expect(b % 360).toBeCloseTo(0, 0);
  });

  it("keeps to the stop order on an out-and-back shape", () => {
    const shape = [at(0, 0), at(1000, 0), at(0, 1)];
    const [out, , back] = headings([at(300, 0), at(1000, 0), at(300, 0)], shape);
    expect(out).toBeCloseTo(90, 0);
    expect(back).toBeCloseTo(270, 0);
  });

  it("falls back to the line between stops when the shape is missing or far away", () => {
    const stops = [at(0, 0), at(400, 0), at(800, 0)];
    expect(headings(stops, [])[1]).toBeCloseTo(90, 0);
    expect(headings(stops, [at(0, 5000), at(0, 9000)])[1]).toBeCloseTo(90, 0);
  });
});

describe("mainHeadings", () => {
  // As at Шота Руставелі (291): one trolleybus line of five turns round there.
  it("leaves out a direction few of the pole's trips take", () => {
    expect(mainHeadings([{ heading: 190, trips: 400 }, { heading: 188, trips: 150 }, { heading: 10, trips: 49 }])).toEqual([190, 188]);
  });

  it("keeps both directions of a pole that truly serves both", () => {
    expect(mainHeadings([{ heading: 90, trips: 60 }, { heading: 270, trips: 40 }])).toEqual([90, 270]);
  });
});
