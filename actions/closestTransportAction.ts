import type { NextFunction, Request, Response } from "express";
import { getRegionalVehicles, getVehiclesLocations } from "../services/microgizService.ts";
import type { VehicleEntity } from "../services/microgizService.ts";
import { regionalRouteNumber } from "../services/regionalService.ts";
import {
  getRouteColor,
  getRouteTextColor,
  formatRouteName,
  getRouteType,
  isLowFloor,
  getTodayServiceIds,
  distanceMeters,
} from "../utils/appHelpers.ts";
import db from "../connections/timetableSqliteDb.ts";
import { getTrips } from "gtfs";
import type { Trip } from "gtfs";
import type { RouteDoc } from "../types/domain.ts";

/** The city bus sign in grey: same shape, not a city route. */
const REGIONAL_COLOR = "#6b6b6b";
/** The regional feed keeps buses for days after their last fix. */
const REGIONAL_FIX_MAX_AGE_SEC = 5 * 60;

/** A regional bus in the shape of a city vehicle; null when it is parked, silent or of an unknown route. */
function regionalVehicle({ vehicle: { vehicle, position, trip, timestamp } }: VehicleEntity) {
  const number = regionalRouteNumber(trip.routeId);
  if (!trip.tripId || !number || Date.now() / 1000 - Number(timestamp) > REGIONAL_FIX_MAX_AGE_SEC) return null;
  return {
    // The two feeds number their vehicles independently.
    id: `regional-${vehicle.id}`,
    regional: true,
    color: REGIONAL_COLOR,
    text_color: "#FFFFFF",
    route: number,
    vehicle_type: "bus",
    routeId: trip.routeId,
    direction: null,
    location: [position.latitude, position.longitude],
    bearing: position.bearing,
    speed: position.speed ?? null,
    lowfloor: false,
  };
}

export default async (req: Request, res: Response, next: NextFunction) => {
  const latitude = parseFloat(req.query.latitude as string);
  const longitude = parseFloat(req.query.longitude as string);
  const rawRadius = parseFloat(req.query.radius as string);
  const radiusMeters = Number.isFinite(rawRadius)
    ? Math.min(3000, Math.max(100, Math.round(rawRadius)))
    : 1000;

  if (
    !isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    res
      .status(400)
      .send(
        "Bad argument: latitude must be between -90 and 90, longitude between -180 and 180",
      );
    return;
  }
  const [vehiclesRaw, regionalRaw] = await Promise.all([
    getVehiclesLocations(),
    req.query.regional === "1" ? getRegionalVehicles() : [],
  ]);
  const isNear = ({ vehicle: { position } }: VehicleEntity) =>
    distanceMeters(position.latitude, position.longitude, latitude, longitude) < radiusMeters;

  const routes: Record<string, RouteDoc> = Object.fromEntries(
    db.getCollection<RouteDoc>("routes").find({}).map((r) => [r.external_id, r]),
  );

  const vehicles = vehiclesRaw
    .filter((i) => !!routes[i.vehicle.trip.routeId])
    .filter(isNear);

  const tripsRaw = await getTrips({
    trip_id: vehicles.map((v) => v.vehicle.trip.tripId).filter((n) => n),
    service_id: await getTodayServiceIds(),
  });
  const trips: Record<string, Trip> = Object.fromEntries(tripsRaw.map((t) => [t.trip_id, t]));

  const result = vehicles.map((i) => {
    const position = i.vehicle.position;
    const route = routes[i.vehicle.trip.routeId];

    return {
      id: i.vehicle.vehicle.id,
      color: getRouteColor(route.short_name),
      text_color: getRouteTextColor(route.short_name),
      route: formatRouteName(route.short_name),
      vehicle_type: getRouteType(route.short_name),
      routeId: String(i.vehicle.trip.routeId),
      direction: route.trip_direction_map?.[String(i.vehicle.trip.tripId)] ?? null,
      location: [position.latitude, position.longitude],
      bearing: position.bearing,
      speed: position.speed ?? null,
      lowfloor: isLowFloor(trips[i.vehicle.trip.tripId], i, route),
    };
  });

  res.set("Cache-Control", `public, s-maxage=5`).set("Cache-Tag", "short").send([
    ...result,
    ...regionalRaw.filter(isNear).map(regionalVehicle).filter((v) => v !== null),
  ]);
};
