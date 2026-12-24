import { hullOf } from '../sim/hulls';
import type { Pilot } from '../sim/pilot';
import { storyPlace, type Line } from '../sim/campaign';
import type { Rumor } from '../sim/rumors';
import type { StationDef } from '../sim/types';
import { icon, wordmark } from './icons';
import { downloadFile, h, tool, PAINTS, type Child } from './elements';
import { BACKUP_LIMIT, readBackup } from '../sim/backup';
import { findStation } from '../sim/systems';
import { stationPanel, type StationStory } from './station-ui';
import type { Preferences } from './preferences';
import { categories, type LocalRoute } from './destinations';
import { distanceText } from './hud';
import { quality } from './render/quality';
import type { PanelCue } from './panel-sound';
import type { TrialCourse, TrialRecords, TrialRun } from './trials';
import { trialPanel, trialPicker } from './trial-ui';
import { dialogue } from './contacts';
import { fieldBook } from './survey-ui';

const TOUCH_CONTROLS: [string,string][] = [
  ['Stick', 'Drag to turn. Release to fly straight.'],
  ['Throttle', 'Slide up or down to set your speed. Hold Boost for a burst.'],
  ['Fire', 'Hold to shoot towards the centre. Use Target to cycle contacts.'],
  ['Nav', 'Choose a local destination. Auto flies you there.'],
  ['Scan', 'Pulse, scan a nearby object or cancel a scan.'],
  ['More', 'Cruise, drift, roll, strafe and switch views.'],
  ['Amber prompt', 'Tap to dock, ride a lane or jump.'],
];

const CONTROLS: [string, string][] = [
  ['Mouse or arrows', 'Steer the ship'], ['Left button', 'Fire at the cursor'],
  ['W / S', 'Throttle up / down'], ['A / D', 'Strafe'], ['Q / E', 'Roll'],
  ['Shift', 'Afterburner'], ['C', 'Cruise engines'], ['Z', 'Drift: turn without changing course'],
  ['F', 'Dock, enter a lane, or use a gate'], ['N', 'Next destination'], ['G', 'Autopilot to destination'],
  ['L', 'Local destinations'], ['T', 'Next target'], ['Right button or R', 'Missile: hold a target near the nose to lock first'], ['X', 'Flares: decoy missiles chasing you'], ['J', 'Star chart and route plotting'], ['V', 'Scanner: pulse for signals, or scan what is close'], ['B', 'Cockpit or chase view'], ['Space', 'Mouse steering on / off'], ['M', 'Mute'], ['P or Esc', 'Pause'],
];

export class Ui {
  private root: HTMLElement;
  private panel: HTMLElement | null = null;

  constructor(root: HTMLElement, private options: Preferences, private changed: () => void) {
    this.root = root;
  }

  get open(): boolean {
    return !!this.panel;
  }

  close(): void {
    this.panel?.remove();
    this.panel = null;
  }

  private show(el: HTMLElement): void {
    this.close();
    this.panel = el;
    this.root.append(el);
  }

  private modal(title: string, ...children: Child[]): HTMLDialogElement {
    const dialog = h('dialog', { className: 'sheet', ariaLabel: title },
      h('header', {}, h('h2', {}, title), tool('close', 'Close', () => dialog.close())),
      h('div', { className: 'sheet-body' }, ...children));
    dialog.onclose = () => dialog.remove();
    this.root.append(dialog);
    dialog.showModal();
    return dialog;
  }

  private manual(): void {
    const touch = this.root.classList.contains('touch');
    const keys = (list: [string,string][]) => h('dl', { className: 'keymap' }, ...list.flatMap(([k,v]) => [h('dt', {}, k), h('dd', {}, v)]));
    this.modal('Flight manual',
      h('h3', {}, 'First run'),
      h('p', {}, "Marta Quell sends you on your first jump. Launch from Low Harbor and follow the amber marker to the Verge Gate. Autopilot will take the lane for you. Use the gate, then come home and dock for your reward."),
      h('h3', {}, 'Getting around'),
      h('p', {}, 'Choose a destination in Nav and engage Auto, or steer by hand. Enter a marked lane for a faster ride. Plot interstellar routes on the star chart, then fly to the marked gate.'),
      h('h3', {}, 'Flight trials'),
      h('p', {}, 'Start a course from the title screen. Fly through each amber ring in order. Hold Boost on the straights and release it for tighter turns. Retry from Pause or press R. Your best times stay on this device, separate from your pilot.'),
      h('h3', {}, 'Contract work'),
      h('p', {}, 'Accept work under Jobs at a station. Track pins a job to your flight display and selects the next stop when you launch or jump. A plotted route takes priority until you arrive or clear it.'),
      h('h3', {}, 'Combat and surveying'),
      h('p', {}, 'Aim for the lead circle ahead of a hostile. Keep the target near your nose until you have a missile lock. Launch flares if a missile follows you. Scan once to find signals, then again up close to collect data.'),
      document.documentElement.dataset.offline === 'ready' ? h('p', { className: 'note' },
        'Ready for offline play. Use Add to Home Screen or Install in your browser menu for quick access. Your pilot is saved in this browser.') : null,
      h('details', { open: touch }, h('summary', {}, 'Touch controls'), keys(TOUCH_CONTROLS)),
      h('details', { open: !touch }, h('summary', {}, 'Keyboard and mouse'), keys(CONTROLS)));
  }

  private settings(): void {
    const { options: o } = this;
    const apply = () => { this.changed(); this.syncSound(); };
    const field = (label: string, el: HTMLElement) => h('label', { className: 'setting' }, h('span', {}, label), el);
    const toggle = (label: string, k: 'muted'|'invert'|'assist'|'calm'|'swapHelm') => {
      const box = h('input', { type: 'checkbox', checked: o[k] });
      box.onchange = () => { o[k] = box.checked; apply(); };
      return field(label, box);
    };
    const slider = (label: string, k: 'sensitivity'|'volume'|'music', min: number, max: number) => {
      const v = h('output');
      const input = h('input', { type: 'range', min: String(min), max: String(max), step: '0.05', value: String(o[k]), ariaLabel: label });
      const display = () => {
        v.value = Math.round(o[k]*100) + '%';
        input.style.setProperty('--fill', (o[k] - min) / (max - min) * 100 + '%');
      };
      display();
      input.oninput = () => {
        o[k] = input.valueAsNumber;
        display();
        apply();
      };
      return field(label, h('span', { className: 'range' }, input, v));
    };
    const controls = h('select', {}, ...[['auto','Automatic'],['touch','Touch'],['mouse','Mouse and keys']].map(([value,label]) => h('option', { value }, label)));
    controls.value = o.controls;
    controls.onchange = () => { o.controls = controls.value as Preferences['controls']; apply(); };
    const scenes = h('select', {}, ...[['auto','Automatic'],['full','Full'],['short','Short'],['off','Off']].map(([value,label]) => h('option', { value }, label)));
    scenes.title = 'Automatic plays the full scene on your first visit to a station, then a short one.';
    scenes.value = o.scenes;
    scenes.onchange = () => { o.scenes = scenes.value as Preferences['scenes']; apply(); };
    const { choice, tier } = quality();
    const gfx = h('select', {}, ...['auto','low','medium','high'].map(value => h('option', { value },
      value === 'auto' && choice === 'auto' ? 'Auto (' + tier + ')' : value[0].toUpperCase() + value.slice(1))));
    gfx.value = choice;
    const restart = h('button', { className: 'main', hidden: true, onclick: () => {
      const url = new URL(location.href);
      url.searchParams.set('quality', gfx.value);
      location.assign(url.href);
    } }, 'Apply graphics and restart');
    gfx.onchange = () => { restart.hidden = gfx.value === choice; };
    const dialog = this.modal('Settings',
      h('h3', {}, icon('audio'), 'Sound'),
      slider('Master volume', 'volume', 0, 1), slider('Music', 'music', 0, 1), toggle('Mute audio', 'muted'),
      h('h3', {}, icon('ship'), 'Flight'),
      field('Controls', controls), slider('Steering', 'sensitivity', .5, 1.8),
      toggle('Touch stick on the right', 'swapHelm'),
      toggle('Invert pitch', 'invert'), toggle('Aim assistance', 'assist'),
      h('h3', {}, icon('eye'), 'Display'),
      toggle('Reduce camera motion', 'calm'), field('Docking scenes', scenes),
      this.panel?.classList.contains('title') ? field('Graphics', gfx) : h('p', { className: 'note' }, 'Graphics on ' + tier + '. Change quality on the title screen.'),
      restart, h('button', { onclick: () => dialog.close() }, 'Done'));
    dialog.classList.add('settings');
  }

  private syncSound(): void {
    const b = this.root.querySelector<HTMLButtonElement>('.audio');
    if (!b) return;
    const mute = this.options.muted;
    b.ariaLabel = b.title = mute ? 'Enable sound' : 'Mute sound';
    b.replaceChildren(icon(mute ? 'muted' : 'audio'));
  }

  mute(): void {
    this.options.muted = !this.options.muted;
    this.changed();
    this.syncSound();
  }

  private tools(): HTMLElement {
    const audio = tool(this.options.muted ? 'muted' : 'audio', this.options.muted ? 'Enable sound' : 'Mute sound', () => this.mute());
    audio.classList.add('audio');
    const full = tool('expand', 'Full screen', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch { full.hidden = true; }
    });
    const sync = () => {
      full.ariaLabel = full.title = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
      full.replaceChildren(icon(document.fullscreenElement ? 'shrink' : 'expand'));
    };
    sync();
    document.onfullscreenchange = sync;
    return h('div', { className: 'tools' },
      tool('guide', 'Flight manual', () => this.manual()), audio,
      tool('settings', 'Settings', () => this.settings()), document.fullscreenEnabled ? full : null);
  }

  private exportButton(p: Pilot) {
    return h('button', { onclick: () => {
      const file = new Blob([JSON.stringify(p)], { type: 'application/json' });
      downloadFile(file, `Triton-${p.callsign.replace(/[^\w-]/g,'_')}-${Date.now()}.json`);
    } }, 'Download pilot backup');
  }

  private pilotFiles(saved: Pilot | null, restore: (p: Pilot) => void) {
    const input = h('input', { type: 'file', accept: '.json,application/json', ariaLabel: 'Pilot file', hidden: true });
    const details = h('div', { className: 'pilot-info', ariaLive: 'polite' });
    const choose = h('button', { onclick: () => input.click() }, 'Choose a pilot file');
    const dialog = this.modal('Pilot files',
      h('p', {}, 'To move a pilot to another device, download the backup and open it there. The file stays on your device.'),
      saved ? this.exportButton(saved) : null, input, choose, details);
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      input.value = '';
      choose.disabled = true;
      details.textContent = 'Checking file…';
      let pilot: Pilot | null = null;
      try {
        if (file.size <= BACKUP_LIMIT) pilot = readBackup(await file.text());
      } catch { /* The file may be temporarily unavailable on a phone. */ }
      choose.disabled = false;
      if (!pilot) {
        details.textContent = 'Could not open this backup. Choose a Project Triton JSON file under 8 MB.';
        return;
      }
      const station = findStation(pilot.lastStation)!.station;
      details.replaceChildren(h('strong', {}, pilot.callsign + ' · ' + hullOf(pilot.ship).name),
        h('p', {}, station.name + ' · ' + pilot.credits.toLocaleString('en') + ' cr · ' + pilot.jumps.length + ' jumps'),
        ...(saved ? [h('p', { className: 'note' }, `Restoring replaces ${saved.callsign} on this device. Download a backup first to keep both.`)] : []),
        h('button', { className: 'main', onclick: () => {
          dialog.close();
          restore(pilot);
        } }, saved ? 'Replace pilot and continue' : 'Restore pilot and continue'));
    };
  }

  title(saved: Pilot | null, onContinue: () => void, onNew: (callsign: string, paint: string) => void,
    restore: (p: Pilot) => void, preview: (paint: string | null) => void, trials: () => void): void {
    let paint: string = PAINTS[0][1];
    const name = h('input', { value: '', placeholder: 'Wayward', maxLength: 16, id: 'callsign', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' });
    const colour = h('span', { className: 'colour', ariaLive: 'polite' }, PAINTS[0][0]);
    const swatches = h('div', { className: 'swatches' }, ...PAINTS.map(([label, color], i) => {
      const b = h('button', { type: 'button', title: label, ariaLabel: label, ariaPressed: String(i === 0), className: i === 0 ? 'on' : '' }, icon('check'));
      b.style.setProperty('--paint', color);
      b.onclick = () => {
        paint = color;
        colour.textContent = label;
        preview(color);
        swatches.querySelectorAll('button').forEach((o) => {
          o.classList.toggle('on', o === b);
          o.ariaPressed = String(o === b);
        });
      };
      return b;
    }));
    const model = h('span');
    const shipName = (useSave: boolean) => {
      const hd = hullOf(useSave && saved ? saved.ship : 'wren');
      model.textContent = hd.name + '  /  ' + hd.role;
    };
    shipName(!!saved);
    const play = h('button', { className: 'main play' }, 'New pilot', icon('arrow'));
    const back = h('button', { type: 'button', className: 'secondary' }, 'Cancel');
    const form = h('form', { hidden: !!saved },
      h('label', { htmlFor: 'callsign' }, 'Callsign'), h('div', { className: 'name-field' }, icon('pilot'), name),
      h('div', { className: 'label' }, 'Ship paint', colour), swatches,
      h('div', { className: 'row' }, saved ? back : null, play));
    const resume = saved ? h('div', { className: 'saved' },
      h('p', { className: 'label' }, 'Current pilot'),
      h('strong', {}, saved.callsign),
      h('p', { className: 'note' }, storyPlace(saved)),
      h('button', { className: 'main play', onclick: onContinue }, 'Continue', icon('arrow')),
      h('button', { className: 'secondary', onclick: () => {
        resume!.hidden = true;
        form.hidden = false;
        preview(paint);
        shipName(false);
      } }, icon('plus'), 'New pilot')) : null;
    back.onclick = () => {
      resume!.hidden = false;
      form.hidden = true;
      preview(null);
      shipName(true);
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!saved) return onNew(name.value, paint);
      const dialog = this.modal('Replace pilot?', h('p', {}, `Starting over will erase ${saved.callsign}’s career on this device.`),
        h('div', { className: 'row' }, h('button', { onclick: () => dialog.close() }, 'Keep pilot'),
          h('button', { className: 'main', onclick: () => { dialog.close(); onNew(name.value, paint); } }, 'Replace pilot')));
    };
    const tools = this.tools();
    tools.prepend(tool('files', 'Pilot files', () => this.pilotFiles(saved, restore)));
    const race = h('button', { className: 'trial-link', ariaLabel: 'Flight trials', onclick: trials },
      icon('timer'), h('span', {}, 'Flight trials'), icon('arrow'));
    this.show(h('section', { className: 'title' }, tools, race,
      h('div', { className: 'title-inner' },
        h('h1', { ariaLabel: 'Project Triton' }, h('span', {}, 'Project'), wordmark()),
        h('p', { className: 'lede' }, 'Haul freight. Dodge pirates. Take the gates.'),
        resume, form),
      h('footer', {}, icon('ship'), model)));
  }

  courses(records: TrialRecords, start: (course: TrialCourse) => void) {
    const dialog = this.modal('Flight trials', ...trialPicker(records, this.root.classList.contains('touch'), course => {
      dialog.close();
      start(course);
    }));
    dialog.classList.add('course-sheet');
  }

  trialPause(run: TrialRun, best: number[] | undefined, resume: () => void, retry: () => void, select: () => void, exit: () => void) {
    this.show(trialPanel(run, best, this.tools(), this.root.classList.contains('touch'), resume, retry, select, exit));
  }

  navigation(system: string, routes: LocalRoute[], canFly: boolean,
    select: (index: number, fly: boolean) => void, close: () => void): void {
    const symbols = { Station: 'dock', Gate: 'gate', Planet: 'planet', Landmark: 'map',
      Lane: 'cruise', Signal: 'scan', Waypoint: 'nav' } as const;
    const rows = routes.map(n => h('div', { className: n.selected ? 'route on' : 'route' },
      h('button', { className: 'mark', ariaCurrent: String(n.selected), onclick: () => select(n.index, false) },
        icon(symbols[n.kind]), h('span', {}, h('strong', {}, n.name),
          h('small', {}, h('b', {}, distanceText(n.distance)), n.label,
            n.via ? h('span', {}, 'via ' + n.via) : null))),
      canFly ? h('button', { className: 'fly', ariaLabel: 'Autopilot to ' + n.name, onclick: () => select(n.index, true) }, icon('auto'), 'Auto') : null));
    const list = h('div', { className: 'routes' }, ...rows);
    const filters = h('nav', { ariaLabel: 'Destinations' });
    for (const group of ['All', ...new Set(Object.values(categories))]) {
      if (group !== 'All' && !routes.some(n => categories[n.kind] === group)) continue;
      const filter = h('button', { ariaPressed: String(group === 'All'), onclick: () => {
        for (const b of filters.children) b.ariaPressed = String(b === filter);
        rows.forEach((row, i) => { row.hidden = group !== 'All' && categories[routes[i].kind] !== group; });
        list.scrollTop = 0;
      } }, group);
      filters.append(filter);
    }
    this.show(h('section', { className: 'local-menu', ariaLabel: system + ' navigation' },
      h('header', {}, h('h2', {}, system, h('span', {}, ' navigation')), tool('close', 'Back to flight', close)),
      h('p', { className: 'note' }, canFly ? 'Choose a marker or use Auto to fly there.' : 'Choose a marker for when you leave the lane.'),
      filters, list));
  }

  starchart(chart: HTMLElement, onClose: () => void): void {
    this.show(h('section', { className: 'starchart' },
      h('header', {}, h('h2', {}, 'Star chart'),
        h('button', { className: 'back-flight', onclick: onClose }, icon('back'), 'Back to flight')),
      h('div', { className: 'chart-body' }, chart,
        h('p', { className: 'note' }, 'Select a system and plot a route to mark the next gate in Nav.'))));
  }

  pause(onResume: () => void, onTitle: () => void, photo: () => void,
    story: { objective: string; heard: Line[]; jobs: string[]; pilot: Pilot; system: string }): void {
    this.show(h('section', { className: 'pause' },
      h('header', {}, h('h2', {}, 'Paused'), this.tools()),
      h('div', { className: 'row' }, h('button', { className: 'main', onclick: onResume }, 'Resume', icon('arrow')),
        h('button', { onclick: photo }, icon('camera'), 'Photo mode'),
        h('button', { onclick: onTitle }, 'Quit to title')),
      story.objective ? h('p', { className: 'pause-objective' }, story.objective) : null,
      story.jobs.length ? h('ul', { className: 'pause-jobs' }, ...story.jobs.map(line => h('li', {}, line))) : null,
      story.heard.length ? h('details', { className: 'pause-heard' }, h('summary', {}, 'Recent transmissions'),
        ...dialogue(story.heard).reverse()) : null,
      h('details', { className: 'pause-heard survey-log' }, h('summary', {}, 'Survey log'), fieldBook(story.pilot, story.system, 'System')),
      h('details', { className: 'pause-heard' }, h('summary', {}, 'Flight controls'),
        h('dl', { className: 'keymap' }, ...(this.root.classList.contains('touch') ? TOUCH_CONTROLS : CONTROLS).flatMap(([k,v]) => [h('dt', {}, k), h('dd', {}, v)]))),
      h('p', { className: 'note' }, 'Your career saves on docking and jumping. Quitting in flight returns you to the last station.'),
    ));
  }

  station(st: StationDef, p: Pilot, rumors: Rumor[],
    hooks: { changed: () => void; launch: () => void; click: (cue?: PanelCue) => void; chart: () => HTMLElement; quit: () => void; saved: () => boolean; photo: () => void },
    story: StationStory): void {
    this.show(stationPanel(st, p, rumors, {
      ...hooks,
      touch: () => this.root.classList.contains('touch'),
      calm: () => this.options.calm,
      confirm: (title, detail, action, onYes) => {
        const dialog = this.modal(title, h('p', {}, detail),
          h('div', { className: 'row' }, h('button', { onclick: () => dialog.close() }, 'Cancel'),
            h('button', { className: 'main', onclick: () => { dialog.close(); onYes(); } }, action)));
      },
      menu: () => {
        const menu = this.modal(p.callsign, this.tools(),
          h('p', { className: 'note' }, hooks.saved() ? 'Your career is saved on this device.' : 'Storage unavailable. Your career lasts until you reload or close this tab.'),
          h('button', { onclick: () => { menu.close(); hooks.photo(); } }, icon('camera'), 'Photo mode'),
          this.exportButton(p),
          h('button', { onclick: () => { menu.close(); hooks.quit(); } }, 'Quit to title'),
          h('button', { className: 'main', onclick: () => menu.close() }, 'Back to station'));
      },
    }, story));
  }
}
