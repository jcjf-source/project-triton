import type { Vector3 } from 'three';
import { fastestLane, remaining, type Destination } from './navigation';
import type { Lane } from './world';

export interface Nav extends Destination {
  name: string;
  job?: string;
  kind?: 'Station' | 'Gate' | 'Planet' | 'Landmark' | 'Lane';
}

export const categories = {
  Station: 'Ports', Gate: 'Gates', Planet: 'Sites', Landmark: 'Sites', Lane: 'Lanes', Signal: 'Sites', Waypoint: 'Sites',
} as const;

export interface LocalRoute {
  index: number;
  name: string;
  kind: keyof typeof categories;
  label: string;
  distance: number;
  selected: boolean;
  via?: string;
}

/** A job or story objective can point to a port or gate. Keep its title and
 * selection priority while still listing it under its physical destination. */
export function localRoutes(navs: Nav[], selected: number, story: Nav | null, from: Vector3,
  lanes: Lane[], cruise: number, canFly: boolean): LocalRoute[] {
  const points = new Map<string, { kind?: Nav['kind']; index: number; rank: number }>();
  for (const [index, n] of navs.entries()) {
    const key = n.pos.toArray().join(',');
    const rank = index === selected ? 0 : n === story || n.job || n.name.startsWith('▸') ? 1 :
      !n.kind ? 2 : n.kind === 'Lane' ? 4 : 3;
    const old = points.get(key);
    if (!old || rank < old.rank) points.set(key, { index, rank, kind: n.kind ?? old?.kind });
    else if (n.kind) old.kind = n.kind;
  }
  return [...points.values()].map<LocalRoute & { rank: number }>(({ index, kind, rank }) => {
    const n = navs[index];
    const goal = n === story ? 'Story' : n.job ? 'Job' : n.name.startsWith('▸') ? 'Route' : null;
    const type = kind ?? (goal ? 'Waypoint' : 'Signal');
    return {
      index, name: n.name, kind: type, label: goal ?? type, selected: index === selected, rank,
      distance: remaining(from, n),
      via: canFly ? fastestLane(from, n, lanes, cruise)?.lane.def.name : undefined,
    };
  }).sort((a, b) => a.rank - b.rank || a.distance - b.distance);
}
