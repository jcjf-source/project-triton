import type { HudState } from './hud';
import { icon } from './icons';

function cell(name: string, text = '') {
  const el = document.createElement('div');
  el.className = name;
  el.textContent = text;
  return el;
}

function value(el: HTMLElement, text: string) {
  if (el.textContent !== text) el.textContent = text;
}

function visible(el: HTMLElement, show: boolean) {
  if (el.hidden === show) el.hidden = !show;
}

function gauge(label: string, className: string) {
  const row = cell('gauge ' + className);
  const track = cell('track');
  const fill = cell('fill');
  const readout = cell('level');
  track.append(fill);
  row.append(cell('caption', label), track, readout);
  let last = -1;
  return {
    row, update(fraction: number) {
      const pct = Math.max(0, Math.min(100, Math.round(fraction * 100)));
      if (pct === last) return;
      last = pct;
      fill.style.transform = 'scaleX(' + pct / 100 + ')';
      value(readout, String(pct));
    },
  };
}

/** Readouts use CSS layout so safe areas, long callsigns and zoom don't change
 * where markers are projected. Only write a number when it actually changes. */
export class Instruments {
  private location = cell('location');
  private pilot = cell('pilot-id');
  private cash = cell('cash');
  private target = cell('target-data');
  private targetName = cell('target-name');
  private targetShield = gauge('SHD','shield');
  private targetHull = gauge('HUL','damage');
  private nav = cell('nav-name');
  private navDist = cell('nav-dist');
  private speed = cell('speed');
  private mode = cell('engine-mode');
  private throttle = gauge('THR', 'thrust');
  private energy = gauge('PWR', 'power');
  private shield = gauge('SHD', 'shield');
  private hull = gauge('HUL', 'armour');
  private ammo = cell('ammo');
  private flare = cell('flares');
  private warning = cell('incoming', 'Incoming missile');
  private lock = cell('lock');
  private jobs = cell('objectives');
  private lane = cell('lane-progress');
  private laneName = cell('lane-name');
  private laneCount = cell('lane-count');
  private laneFill = cell('lane-fill');
  private lastCredits = -1;
  private lastJumps = -1;

  constructor(root: HTMLElement, objective: HTMLElement) {
    const group = cell('instruments');
    const mission = cell('orders');
    const system = cell('system');
    system.append(icon('planet'), this.location);
    mission.append(system, objective, this.jobs);
    const ship = cell('gauges');
    const speed = cell('flight-speed');
    speed.append(this.speed, cell('unit', 'm/s'), this.mode, this.throttle.row);
    const status = cell('vitals');
    status.append(this.energy.row, this.shield.row, this.hull.row);
    const rack = cell('rack');
    rack.append(icon('missile'), this.ammo, icon('flares'), this.flare);
    ship.append(speed, status, rack);
    const route = cell('route-hud');
    route.append(icon('nav'), this.nav, this.navDist);
    const record = cell('record');
    record.append(this.pilot, this.cash);
    this.target.append(this.targetName, this.targetShield.row, this.targetHull.row);
    const help = cell('help-keys');
    for (const [key, action] of [['L','Nav'], ['G','Auto'], ['V','Scan'], ['J','Chart'], ['H','Pause']]) {
      const button = document.createElement('kbd');
      button.textContent = key;
      help.append(button, action);
    }
    this.lane.hidden = true;
    const rail = cell('lane-track');
    rail.append(this.laneFill);
    this.lane.append(this.laneName, this.laneCount, rail);
    group.append(mission, ship, route, record, help, this.target, this.warning, this.lock, this.lane);
    root.append(group);
  }

  update(s: HudState) {
    if (!s.touch) {
      value(this.location, s.system);
      value(this.pilot, s.callsign);
      if (this.lastCredits !== s.credits || this.lastJumps !== s.jumps) {
        this.lastCredits = s.credits;
        this.lastJumps = s.jumps;
        value(this.cash, s.credits.toLocaleString('en') + ' cr  /  ' + s.jumps + (s.jumps === 1 ? ' jump' : ' jumps'));
      }
      value(this.jobs, (s.objectives ?? []).join('\n'));
      value(this.nav, s.nav);
      value(this.navDist, s.range);
      this.throttle.update(s.throttle);
    }
    value(this.speed, String(Math.round(s.speed)));
    value(this.mode, s.charging ? 'Charge · ' + (Math.ceil(s.charging * 10) / 10).toFixed(1) + 's' : s.mode || 'Manual');
    visible(this.lane, !!s.lane);
    if (s.lane) {
      const l = s.lane;
      if (this.laneName.textContent !== l.name) {
        value(this.laneName, l.name);
        this.lane.style.setProperty('--step', (100 / (l.rings - 1)) + '%');
      }
      value(this.laneCount, 'Ring ' + l.ring + ' / ' + l.rings);
      this.laneFill.style.transform = 'scaleX(' + l.fraction + ')';
    }
    this.energy.update(s.energy);
    this.shield.update(s.shield);
    this.hull.update(s.hull);
    this.hull.row.classList.toggle('damage', s.hull < .35);
    visible(this.target, !!s.target);
    if (s.target) {
      value(this.targetName, s.target.name);
      this.targetShield.update(s.target.shield);
      this.targetHull.update(s.target.hull);
    }
    const m = s.missiles;
    if (m) {
      value(this.ammo, '×' + m.count);
      value(this.flare, '×' + m.flares);
      visible(this.warning, m.incoming);
      visible(this.lock, !!m.lock);
      this.lock.classList.toggle('solid', m.lock >= 1);
      value(this.lock, m.lock >= 1 ? 'Missile lock' : 'Locking ' + Math.round(m.lock*100) + '%');
    }
  }
}
