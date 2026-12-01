import type { Building } from "../api/buildings";
import type { LocationType, Pathway, Waypoint } from "../api/pathways";
import { haversineMeters } from "./geo";
import type { Coordinate, MapPoint } from "./geo";

type RouteNode = { key: string; mapPoint: MapPoint; coordinate: Coordinate | null };
type RouteEdge = { to: string; pathway: Pathway };
type FoundRoute = { points: MapPoint[]; segments: Pathway[]; distanceMeters: number };
type SearchState = { key: string; nodeKeys: string[]; segments: Pathway[]; distanceMeters: number; waypointCount: number };
const MAX_ROUTE_WAYPOINTS = 10;
const MAX_ROUTE_SEARCH_STATES = 10_000;

export type CampusPath = {
  startWaypoint: Waypoint;
  startDistanceMeters: number;
  points: MapPoint[];
  segments: Pathway[];
  includesRestricted: boolean;
  includesNonAccessible: boolean;
};

function nodeKey(type: LocationType, id: number): string {
  return type + ":" + id;
}

function coordinate(latitude: unknown, longitude: unknown): Coordinate | null {
  if (latitude == null || longitude == null || latitude === "" || longitude === "") return null;
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) return null;
  return { latitude: lat, longitude: lon };
}

function mapPoint(mapX: unknown, mapY: unknown): MapPoint | null {
  if (mapX == null || mapY == null || mapX === "" || mapY === "") return null;
  const x = Number(mapX);
  const y = Number(mapY);
  if (!Number.isFinite(x) || x < 0 || x > 100 || !Number.isFinite(y) || y < 0 || y > 100) return null;
  return { x, y };
}

function pathDistance(from: RouteNode, to: RouteNode): number {
  if (from.coordinate && to.coordinate) return Math.max(1, haversineMeters(from.coordinate, to.coordinate));
  return Math.max(1, Math.hypot(from.mapPoint.x - to.mapPoint.x, from.mapPoint.y - to.mapPoint.y) * 10);
}

function routeThroughWaypoints(
  start: string,
  end: string,
  nodes: Map<string, RouteNode>,
  adjacency: Map<string, RouteEdge[]>,
  allowRestricted: boolean,
  accessibleOnly: boolean,
  minimumWaypointCount: number,
): FoundRoute | null {
  const startNode = nodes.get(start);
  if (!startNode) return null;
  let best: FoundRoute | null = null;
  let explored = 0;
  const visit = (current: SearchState) => {
    if (explored >= MAX_ROUTE_SEARCH_STATES) return;
    explored += 1;
    if (current.key === end) {
      if (current.waypointCount >= minimumWaypointCount
        && (!best || current.distanceMeters < best.distanceMeters)) {
        best = {
        points: current.nodeKeys.map((key) => nodes.get(key)!.mapPoint),
        segments: current.segments,
        distanceMeters: current.distanceMeters,
      };
      }
      return;
    }
    if (best && current.distanceMeters >= best.distanceMeters) return;

    const fromNode = nodes.get(current.key);
    if (!fromNode) return;
    const edges = (adjacency.get(current.key) ?? []).map((edge) => ({
      edge,
      target: nodes.get(edge.to),
    })).filter((item): item is { edge: RouteEdge; target: RouteNode } => item.target != null)
      .sort((a, b) => pathDistance(fromNode, a.target) - pathDistance(fromNode, b.target));

    for (const { edge, target: toNode } of edges) {
      if (!allowRestricted && edge.pathway.status === "restricted") continue;
      if (accessibleOnly && !edge.pathway.accessible) continue;
      if (current.nodeKeys.includes(edge.to)) continue;
      const isDestination = edge.to === end;
      const isWaypoint = edge.to.startsWith("waypoint:");
      if (!isDestination && !isWaypoint) continue;
      const waypointCount = current.waypointCount + (isWaypoint ? 1 : 0);
      if (waypointCount > MAX_ROUTE_WAYPOINTS) continue;
      if (isDestination && waypointCount < minimumWaypointCount) continue;
      visit({
        key: edge.to,
        nodeKeys: [...current.nodeKeys, edge.to],
        segments: [...current.segments, edge.pathway],
        distanceMeters: current.distanceMeters + pathDistance(fromNode, toNode),
        waypointCount,
      });
    }
  };
  visit({ key: start, nodeKeys: [start], segments: [], distanceMeters: 0, waypointCount: 1 });
  return best;
}

/** Finds the shortest overall route after snapping to the nearest connected campus waypoint. */
export function findCampusPath(
  from: Coordinate,
  destination: Building,
  buildings: readonly Building[],
  waypoints: readonly Waypoint[],
  pathways: readonly Pathway[],
  preferAccessiblePathways = false,
): CampusPath | null {
  const nodes = new Map<string, RouteNode>();
  const campusBuildings = buildings.some((item) => item.id === destination.id)
    ? buildings
    : [...buildings, destination];

  for (const building of campusBuildings) {
    const point = mapPoint(building.mapX, building.mapY);
    if (!point) continue;
    nodes.set(nodeKey("building", building.id), {
      key: nodeKey("building", building.id),
      mapPoint: point,
      coordinate: coordinate(building.latitude, building.longitude),
    });
  }
  for (const waypoint of waypoints) {
    const point = mapPoint(waypoint.mapX, waypoint.mapY);
    const gps = coordinate(waypoint.latitude, waypoint.longitude);
    if (!point || !gps) continue;
    nodes.set(nodeKey("waypoint", waypoint.id), {
      key: nodeKey("waypoint", waypoint.id),
      mapPoint: point,
      coordinate: gps,
    });
  }

  const destinationKey = nodeKey("building", destination.id);
  if (!nodes.has(destinationKey)) return null;
  const adjacency = new Map<string, RouteEdge[]>();
  for (const pathway of pathways) {
    if (pathway.status === "closed") continue;
    if (pathway.fromType === "facility" || pathway.toType === "facility") continue;
    const fromKey = nodeKey(pathway.fromType, pathway.fromId);
    const toKey = nodeKey(pathway.toType, pathway.toId);
    if (!nodes.has(fromKey) || !nodes.has(toKey)) continue;
    const edges = adjacency.get(fromKey) ?? [];
    edges.push({ to: toKey, pathway });
    adjacency.set(fromKey, edges);
  }

  const candidates = waypoints.flatMap((waypoint) => {
    const key = nodeKey("waypoint", waypoint.id);
    const node = nodes.get(key);
    if (!node?.coordinate) return [];
    return [{ waypoint, key, distance: haversineMeters(from, node.coordinate) }];
  }).sort((a, b) => a.distance - b.distance);

  const chooseRoute = (allowRestricted: boolean, accessibleOnly: boolean): CampusPath | null => {
    let best: CampusPath | null = null;
    let bestTotalDistance = Number.POSITIVE_INFINITY;
    for (const candidate of candidates) {
      const route = routeThroughWaypoints(candidate.key, destinationKey, nodes, adjacency, allowRestricted, accessibleOnly, 1);
      if (!route) continue;
      const totalDistance = candidate.distance + route.distanceMeters;
      if (totalDistance >= bestTotalDistance) continue;
      bestTotalDistance = totalDistance;
      best = {
        startWaypoint: candidate.waypoint,
        startDistanceMeters: candidate.distance,
        points: route.points,
        segments: route.segments,
        includesRestricted: route.segments.some((segment) => segment.status === "restricted"),
        includesNonAccessible: route.segments.some((segment) => !segment.accessible),
      };
    }
    return best;
  };

  if (preferAccessiblePathways) {
    return chooseRoute(false, true)
      ?? chooseRoute(false, false)
      ?? chooseRoute(true, true)
      ?? chooseRoute(true, false);
  }
  return chooseRoute(false, false) ?? chooseRoute(true, false);
}
