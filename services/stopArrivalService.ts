import * as metrics from "../utils/metrics.ts";
import { getTrips } from "gtfs";
import type { Trip } from "gtfs";
import {
  formatRouteName,
  getRouteColor,
  getRouteTextColor,
  getRouteType,
  getDirectionByTrip,
  cleanUpStopName,
  getTextWaitTime,
  isLowFloor,
} from "../utils/appHelpers.ts";
import { getArrivalTimes, getVehiclesLocations, isGpsLost } from "./microgizService.ts";
import { getScheduledArrivalsForStop } from "./stopScheduleService.ts";
import type { ScheduledArrival } from "./stopScheduleService.ts";

import timetableDb from "../connections/timetableSqliteDb.ts";
import type { RouteDoc, StopDoc, Transfer, VehicleType } from "../types/domain.ts";

type RouteInfo = Partial<Omit<Transfer, "_id" | "id">> & {
  color?: string;
  route?: string;
  vehicle_type?: VehicleType;
};

/** A live arrival from trip_updates, joined with the vehicle's position when the feed has one. */
export type LiveArrival = RouteInfo & {
  route_id: string;
  direction: number | null;
  lowfloor: boolean;
  end_stop: string;
  arrival_time: string;
  time_left: string;
  vehicle_id: string | null | undefined;
  location?: [number, number];
  bearing?: number | null;
};

export type StopArrival = LiveArrival | ScheduledArrival;

// The Worker answers every /signal with X-Pulse-Subscribers: how many sockets
// the pulse actually reached. Nobody watches the map for most of the day, and
// this endpoint fires on every /stops/:code hit — so a scraper polling stops
// was spending the Worker's whole free-tier request budget broadcasting into an
// empty room. When a signal lands on zero subscribers, stop posting for a
// while; the first post after the window is the probe that notices a viewer has
// arrived. Worst case a new viewer waits out the window before pulses resume.
const EMPTY_ROOM_MUTE_MS = 30_000;
let pulseMutedUntil = 0;

// Test seam: the mute is module state, so a test that leaves it set would
// silently disarm the next one.
export function resetPulseMute(): void {
  pulseMutedUntil = 0;
}

function emitPulseSignal(stop: Partial<StopDoc>): void {
  const url = process.env.PULSE_WORKER_URL ?? '';
  const secret = process.env.PULSE_SIGNAL_SECRET ?? '';
  if (!url || !secret) return;
  const [lat, lng] = stop.location?.coordinates ?? [];
  if (typeof lat !== 'number' || typeof lng !== 'number') return;
  if (Date.now() < pulseMutedUntil) return;
  fetch(`${url}/signal`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${secret}`,
    },
    body: JSON.stringify({ lat, lng, code: stop.code ?? null }),
    signal: AbortSignal.timeout(3000),
  })
    .then((response) => {
      // Absent on a 429 or an error response, and on anything that is not the
      // room reporting its fan-out. No count is not the same as a count of
      // zero, so leave the mute alone rather than guessing.
      const reported = response?.headers?.get?.('X-Pulse-Subscribers');
      if (reported === null || reported === undefined) return;
      pulseMutedUntil = Number(reported) === 0 ? Date.now() + EMPTY_ROOM_MUTE_MS : 0;
    })
    .catch(() => {});
}

const stopArrivalService = {
  getTimetableForStop: async function (
    stop: StopDoc,
    { skipPulse = false }: { skipPulse?: boolean } = {},
  ): Promise<StopArrival[]> {
    const now = new Date();

    const allRoutesRaw = timetableDb.getCollection<RouteDoc>("routes").find({});

    // Arrivals come from trip_updates and are the core of the response; the
    // position feed is supplementary (map rendering only). A position-feed
    // failure must not zero out the arrivals, so it degrades to no positions
    // rather than rejecting the whole request.
    //
    // A trip_updates failure used to reject the whole call, which the action
    // turned into an empty list — the stop then looked exactly like "nothing is
    // coming". It now degrades the same way: no live arrivals, and the schedule
    // fallback below carries the response.
    const [closestVehiclesRaw, vehiclesLocationsRaw] = await Promise.all([
      getArrivalTimes().catch((e) => {
        metrics.captureException(e);
        metrics.count('stop_timetable.arrivals_unavailable', 1, { stop: String(stop.code) });
        return [];
      }),
      getVehiclesLocations().catch((e) => {
        metrics.captureException(e);
        metrics.count('stop_timetable.positions_unavailable', 1, { stop: String(stop.code) });
        return [];
      }),
    ]);

    const routesByRouteId: Record<string, RouteDoc> = Object.fromEntries(
      allRoutesRaw.map((r) => [r.external_id, r]),
    );

    // Build new objects rather than overwriting tripUpdate.stopTimeUpdate: the
    // feed's entities are kept by microgizService as its stale fallback and
    // shared with the vehicle lookups, so collapsing the array in place left
    // the next reader of that cached feed an object where it expects a list.
    const closestVehicles = closestVehiclesRaw
      .map((entity) => entity.tripUpdate)
      .filter((tu) => Array.isArray(tu?.stopTimeUpdate))
      .map((tu) => ({
        trip: tu!.trip,
        vehicle: tu!.vehicle,
        stopTimeUpdate: tu!.stopTimeUpdate!.find((st) => st.stopId == stop.microgiz_id),
      }))
      .filter((i) => i.stopTimeUpdate)
      // A stop_time_update can name our stop and carry no time at all: that is
      // the NO_DATA sentinel gtfs-eta appends to fence off the stops past its
      // prediction horizon (a stop deliberately without times). Reading .time
      // off it threw, and the throw took down the whole request — the stop then
      // served [] even when other trips had perfectly good predictions for it.
      // No times means no prediction from this trip, nothing more.
      .filter((i) => i.stopTimeUpdate?.arrival || i.stopTimeUpdate?.departure)
      .map((i) => {
        const time = (i.stopTimeUpdate!.arrival || i.stopTimeUpdate!.departure)!;
        return {
          time: parseInt(`${time.time}000`),
          route_id: i.trip.routeId!,
          trip_id: i.trip.tripId!,
          vehicle: i.vehicle?.id,
        };
      })
      .filter((i) => Number.isFinite(i.time) && new Date(i.time) >= now)
      .sort((a, b) => a.time - b.time);

    const tripsRaw = await getTrips({
      trip_id: closestVehicles.map((v) => v.trip_id),
    });

    const trips: Record<string, Trip> = Object.fromEntries((tripsRaw ?? []).map((t) => [t.trip_id, t]));

    const vehiclesIds = closestVehicles.map((v) => v.vehicle);
    const vehiclesLocations = vehiclesLocationsRaw.filter((entity) =>
      vehiclesIds.includes(entity.vehicle.vehicle.id),
    );
    const result = closestVehicles.map((vh): LiveArrival | null => {
      let routeInfoRaw = stop.transfers.find((i) => i.id == vh.route_id);
      let routeInfo: RouteInfo = {};
      if (routeInfoRaw) {
        const { _id, id, ...rest } = routeInfoRaw;
        routeInfo = rest;
      } else {
        const routeObj = routesByRouteId[vh.route_id];
        if (!routeObj) {
          return null;
        }
        console.error(
          `No binding for route ${formatRouteName(routeObj.short_name)} to stop ${stop.name} (${stop.code})`,
        );
        routeInfo = {
          color: getRouteColor(routeObj.short_name),
          text_color: getRouteTextColor(routeObj.short_name),
          route: formatRouteName(routeObj.short_name),
          vehicle_type: getRouteType(routeObj.short_name),
        };
      }

      // The position feed is fetched separately from trip_updates and is not
      // snapshot-consistent with it: a vehicle mid-stop routinely blinks out of
      // the position feed for a poll or two while still having a valid arrival
      // prediction. Position is only needed for map rendering, so a missing one
      // must not suppress the arrival itself.
      const vehicleLocation = vehiclesLocations.find(
        (entity) => entity.vehicle.vehicle.id == vh.vehicle,
      );
      let vehicleInfo: Pick<LiveArrival, "vehicle_id" | "location" | "bearing">;
      if (vehicleLocation) {
        const position = vehicleLocation.vehicle.position;
        vehicleInfo = {
          vehicle_id: vehicleLocation.vehicle.vehicle.id,
          location: [parseFloat(position.latitude.toFixed(5)), parseFloat(position.longitude.toFixed(5))],
          bearing: position.bearing,
        };
      } else {
        vehicleInfo = { vehicle_id: vh.vehicle };
      }

      const trip = trips[vh.trip_id];
      return {
        route_id: vh.route_id,
        direction: getDirectionByTrip(vh.trip_id, routesByRouteId[vh.route_id]),
        lowfloor: vehicleLocation
          ? isLowFloor(trip, vehicleLocation, routesByRouteId[vh.route_id])
          : false,
        end_stop:
          trip && trip.trip_headsign ? cleanUpStopName(trip.trip_headsign) : "",
        arrival_time: new Date(vh.time).toUTCString(),
        time_left: getTextWaitTime(vh.time),
        ...vehicleInfo,
        ...routeInfo,
      };
    });

    const liveTimetable = result.filter((i): i is LiveArrival => !!i);

    // No live prediction does not mean nothing is coming: the feed only covers
    // each vehicle's next few stops, so an outer stop goes blank between the
    // moments a vehicle is close enough to be predicted. Falling back to the
    // published schedule keeps the stop answering the rider's actual question
    // instead of showing an empty page mid-service.
    let timetable: StopArrival[] = liveTimetable;
    if (!liveTimetable.length) {
      timetable = getScheduledArrivalsForStop(stop, routesByRouteId, { now });
    } else if (await isGpsLost()) {
      // One vehicle with working GPS must not hide every other route here.
      const liveRoutes = new Set(liveTimetable.map((i) => i.route_id));
      const silent = stop.transfers.filter((t) => !liveRoutes.has(t.id));
      timetable = [
        ...liveTimetable,
        ...getScheduledArrivalsForStop({ ...stop, transfers: silent }, routesByRouteId, { now }),
      ].sort((a, b) => Date.parse(a.arrival_time) - Date.parse(b.arrival_time));
    }

    // arrivals_count stays the *live* count so the schedule fallback cannot
    // paper over a feed-side regression in the dashboards; schedule_fallback
    // is what the rider was served instead.
    metrics.count('stop_timetable.request', 1, { stop: String(stop.code) });
    metrics.distribution('stop_timetable.arrivals_count', liveTimetable.length, { stop: String(stop.code) });
    const arrivalsWithoutPosition = liveTimetable.filter((i) => !i.location).length;
    if (arrivalsWithoutPosition > 0) {
      metrics.count('stop_timetable.arrival_without_position', arrivalsWithoutPosition, { stop: String(stop.code) });
    }
    if (liveTimetable.length === 0) {
      metrics.count('stop_timetable.empty', 1, { stop: String(stop.code) });
      metrics.distribution('stop_timetable.schedule_fallback', timetable.length, { stop: String(stop.code) });
    }

    if (!skipPulse) emitPulseSignal(stop);

    return timetable;
  },
};

export default stopArrivalService;
