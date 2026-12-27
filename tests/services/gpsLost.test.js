import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { isGpsLost, __resetGpsLostCache } from "../../services/microgizService.js";

const status = (body, ok = true) => ({ ok, json: async () => body });

describe("isGpsLost", () => {
  beforeEach(() => {
    __resetGpsLostCache();
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reads the verdict from gtfs-eta's status sidecar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(status({ gps_lost: true })));
    expect(await isGpsLost()).toBe(true);
  });

  it("asks at most once per 30 s, then notices recovery", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(status({ gps_lost: true }));
    vi.stubGlobal("fetch", fetch);
    await Promise.all([isGpsLost(), isGpsLost()]);
    expect(await isGpsLost()).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);

    fetch.mockResolvedValue(status({ gps_lost: false }));
    vi.setSystemTime(Date.now() + 31_000);
    expect(await isGpsLost()).toBe(false);
  });

  it.each([
    ["the request fails", () => Promise.reject(new Error("down"))],
    ["the answer is an error", () => Promise.resolve(status(null, false))],
    ["an older gtfs-eta omits the field", () => Promise.resolve(status({ entities: 5 }))],
  ])("assumes GPS works when %s", async (_name, reply) => {
    vi.stubGlobal("fetch", vi.fn(reply));
    expect(await isGpsLost()).toBe(false);
  });
});
