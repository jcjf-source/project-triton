import type { HazardDef, HazardKind, SystemDef, Vec3 } from './types';

export const HAZARD_INFO: Record<HazardKind, { enter: string; color: string }> = {
  radiation: { enter: 'radiation is stripping your shields', color: '#ffb040' },
  ion: { enter: 'ion charge, cruise engines offline', color: '#80c8ff' },
  toxic: { enter: 'corrosive cloud, shields will not recharge', color: '#9aff60' },
};

/** The hazard a point is inside, if any. */
export function hazardAt(sys: SystemDef, p: Vec3): HazardDef | null {
  return (sys.hazards ?? []).find((h) => Math.hypot(p[0] - h.pos[0], p[1] - h.pos[1], p[2] - h.pos[2]) < h.radius) ?? null;
}

/** What a second inside a hazard does to a ship, as rates per second. Hull never goes below `floor` of its maximum. */
export const HAZARD_RATES: Record<HazardKind, { shield: number; hull: number; energy: number; cruise: boolean; regen: boolean }> = {
  radiation: { shield: 0.18, hull: 0.6, energy: 0, cruise: true, regen: false },
  ion: { shield: 0, hull: 0, energy: 0.35, cruise: false, regen: true },
  toxic: { shield: 0.04, hull: 0.5, energy: 0, cruise: true, regen: false },
};
export const HAZARD_HULL_FLOOR = 0.2;
