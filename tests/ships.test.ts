import { describe, expect, it } from 'vitest';
import { engineMix, VOICES, type EngineState } from '../src/game/engine-voice';
import { FlightBody, IDLE } from '../src/game/flight';
import { dps, HULLS, SHIP_IDS, swapCost } from '../src/sim/hulls';
import { cargoUsed, GUN_DAMAGE, holdSize, missilesOf, newPilot, recordJump, shieldMax } from '../src/sim/pilot';
import { loadPilot, savePilot } from '../src/sim/save';
import { buyMissiles, buyShip, MISSILE_PRICE, REPAINT_COST, repaint, shipRefusal } from '../src/sim/trade';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe('hulls', () => {
  const hulls = Object.values(HULLS);
  const best = (pick: (h: (typeof hulls)[number]) => number) => hulls.reduce((a, b) => (pick(b) > pick(a) ? b : a)).id;

  it('each have a job they are best at', () => {
    expect(best((h) => h.flight.turn)).toBe('kestrel');
    expect(best((h) => dps(h, 10))).toBe('kestrel');
    expect(best((h) => h.hold)).toBe('drayhorse');
    expect(best((h) => h.armor)).toBe('drayhorse');
    expect(best((h) => h.flight.cruise)).toBe('lantern');
    expect(best((h) => h.shield)).toBe('lantern');
  });

  it('pay for their strengths somewhere', () => {
    for (const h of hulls) {
      if (h.id === 'wren') continue;
      const worse = [h.flight.turn < HULLS.wren.flight.turn, h.hold < 1, h.armor < 1, h.flight.speed < HULLS.wren.flight.speed, h.guns.length < 2];
      expect(worse.some(Boolean)).toBe(true);
    }
  });

  it('fly faster or slower to match their stats', () => {
    const top = (id: keyof typeof HULLS) => {
      const b = new FlightBody(HULLS[id].flight);
      b.throttle = 1;
      for (let i = 0; i < 600; i++) b.step(1 / 60, IDLE);
      return b.vel.length();
    };
    expect(top('kestrel')).toBeGreaterThan(top('wren'));
    expect(top('wren')).toBeGreaterThan(top('drayhorse'));
  });

  it('roll and strafe to match their size', () => {
    const rolled = (id: keyof typeof HULLS) => {
      const b = new FlightBody(HULLS[id].flight);
      for (let i = 0; i < 18; i++) b.step(1 / 60, { ...IDLE, roll: 1 });
      return 1 - Math.abs(b.quat.w);
    };
    expect(rolled('kestrel')).toBeGreaterThan(rolled('wren'));
    expect(rolled('wren')).toBeGreaterThan(rolled('drayhorse'));
    expect(HULLS.kestrel.flight.strafe).toBeGreaterThan(HULLS.drayhorse.flight.strafe);
  });

  it('seat the pilot inside the hull', () => {
    for (const h of Object.values(HULLS)) expect(Math.hypot(...h.cockpit)).toBeLessThan(h.radius + 2);
  });

  it('each sound different', () => {
    expect(new Set(hulls.map((h) => h.engine)).size).toBe(hulls.length);
    expect(new Set(hulls.map((h) => h.gunPitch)).size).toBe(hulls.length);
  });
});

describe('shipyard', () => {
  it('trades in the old hull and keeps the upgrades', () => {
    const p = newPilot('T', '#fff', 1);
    p.credits = 20000;
    p.loadout.hold = 2;
    expect(buyShip(p, 'drayhorse')).toBe(true);
    expect(p.credits).toBe(20000 - HULLS.drayhorse.price);
    expect(holdSize(p)).toBe(Math.round(35 * HULLS.drayhorse.hold));
    expect(shieldMax(p)).toBeGreaterThan(60);
    const before = p.credits;
    expect(buyShip(p, 'wren')).toBe(true);
    expect(p.credits).toBe(before - swapCost('drayhorse', 'wren'));
    expect(p.credits).toBeGreaterThan(before);
    expect(p.loadout.hold).toBe(2);
  });

  it('refuses what you cannot afford, already own, or cannot fit your cargo into', () => {
    const p = newPilot('T', '#fff', 1);
    expect(shipRefusal(p, 'wren')).toBe('owned');
    expect(shipRefusal(p, 'lantern')).toBe('credits');
    expect(buyShip(p, 'lantern')).toBe(false);
    p.credits = 50000;
    p.cargo.alloy = 20;
    expect(shipRefusal(p, 'kestrel')).toBe('cargo');
    p.cargo.alloy = 4;
    expect(buyShip(p, 'kestrel')).toBe(true);
    expect(cargoUsed(p)).toBe(4);
  });

  it('repaints for a fee, and not for nothing', () => {
    const p = newPilot('T', '#e0762f', 1);
    const before = p.credits;
    expect(repaint(p, '#e0762f')).toBe(false);
    expect(repaint(p, '#3f6fd0')).toBe(true);
    expect(p.paint).toBe('#3f6fd0');
    expect(p.credits).toBe(before - REPAINT_COST);
    p.credits = 10;
    expect(repaint(p, '#d9d4c5')).toBe(false);
  });

  it('sells a heavy gunship that out-armours everything but the hauler', () => {
    const b = HULLS.bastion;
    expect(b.armor).toBeGreaterThan(HULLS.kestrel.armor);
    expect(b.armor).toBeLessThan(HULLS.drayhorse.armor);
    expect(b.guns.length).toBe(3);
    expect(b.price).toBe(Math.max(...Object.values(HULLS).map((h) => h.price)));
  });

  it('starts with a full missile rack and restocks what it can pay for', () => {
    const p = newPilot('T', '#fff', 1);
    expect(missilesOf(p)).toBe(HULLS.wren.missiles);
    p.missiles = 0;
    p.credits = MISSILE_PRICE * 2 + 5;
    expect(buyMissiles(p)).toBe(2);
    expect(missilesOf(p)).toBe(2);
    expect(p.credits).toBe(5);
    p.credits = 99999;
    buyShip(p, 'drayhorse');
    expect(missilesOf(p)).toBeLessThanOrEqual(HULLS.drayhorse.missiles);
    expect(HULLS.bastion.missiles).toBe(Math.max(...Object.values(HULLS).map((h) => h.missiles)));
  });

  it('repairs the new hull', () => {
    const p = newPilot('T', '#fff', 1);
    p.credits = 50000;
    p.hull = 12;
    buyShip(p, 'kestrel');
    expect(p.hull).toBe(100);
  });

  it('remembers the ship in saves and jump records, and upgrades old saves', () => {
    const store = memory();
    const p = newPilot('T', '#fff', 1);
    p.credits = 50000;
    buyShip(p, 'lantern');
    expect(recordJump(p, 'halden', 'verge').ship).toBe('lantern');
    savePilot(store, p);
    expect(loadPilot(store)?.ship).toBe('lantern');
    delete p.ship;
    savePilot(store, p);
    expect(loadPilot(store)?.ship).toBe('wren');
  });

  it('gives every hull a gun at every tier', () => {
    for (const id of SHIP_IDS) for (const t of [1, 2, 3] as const) expect(dps(HULLS[id], GUN_DAMAGE[t])).toBeGreaterThan(40);
  });
});

describe('engine sound', () => {
  const at = (s: Partial<EngineState>): EngineState => ({ throttle: 0, speed: 0, boost: false, cruise: 'off', charge: 0, turn: 0, drift: false, alive: true, ...s });

  it('revs up with the throttle on every engine', () => {
    for (const id of SHIP_IDS) {
      const v = HULLS[id].engine;
      let last = engineMix(v, at({}));
      for (const t of [0.25, 0.5, 0.75, 1]) {
        const m = engineMix(v, at({ throttle: t, speed: t }));
        expect(m.humFreq).toBeGreaterThan(last.humFreq);
        expect(m.whineFreq).toBeGreaterThan(last.whineFreq);
        expect(m.whineGain).toBeGreaterThan(last.whineGain);
        expect(m.rumbleGain).toBeGreaterThanOrEqual(last.rumbleGain);
        last = m;
      }
    }
  });

  it('roars on the afterburner and sings on cruise', () => {
    const full = engineMix('turbine', at({ throttle: 1, speed: 1 }));
    const burn = engineMix('turbine', at({ throttle: 1, speed: 2, boost: true }));
    expect(full.roarGain).toBe(0);
    expect(burn.roarGain).toBeGreaterThan(0);
    expect(burn.humFreq).toBeGreaterThan(full.humFreq);
    const half = engineMix('turbine', at({ cruise: 'charging', charge: 0.5 }));
    const on = engineMix('turbine', at({ cruise: 'on', speed: 4 }));
    expect(half.cruiseGain).toBeGreaterThan(0);
    expect(on.cruiseGain).toBeGreaterThan(half.cruiseGain);
    expect(on.cruiseFreq).toBeGreaterThan(half.cruiseFreq);
  });

  it('goes quiet when the ship is gone', () => {
    const m = engineMix('diesel', at({ throttle: 1, boost: true, alive: false }));
    for (const k of ['motorGain', 'humGain', 'whineGain', 'rumbleGain', 'roarGain', 'crackleGain', 'cruiseGain', 'rcsGain', 'shimmerGain'] as const) expect(m[k]).toBe(0);
  });

  it('gives pirates a drive of their own', () => {
    const bases = Object.values(VOICES).map((v) => v.base);
    expect(new Set(bases).size).toBe(bases.length);
    expect(SHIP_IDS.map((id) => HULLS[id].engine)).not.toContain('snarl');
  });

  it('puts each engine in its own register', () => {
    const f = SHIP_IDS.map((id) => engineMix(HULLS[id].engine, at({ throttle: 0.5 })).humFreq);
    expect(new Set(f.map((x) => Math.round(x / 8))).size).toBe(f.length);
  });
});
