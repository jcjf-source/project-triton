import { h } from './elements';
import { icon } from './icons';
import { FACTIONS } from '../sim/factions';
import type { SystemDef } from '../sim/types';

/** The system's name, owner and one line about it, faded in over the view when you arrive. */
export class SystemCard {
  private el = document.createElement('div');

  private progress = h('div');
  private passage = h('div', { className: 'passage' });

  constructor(root: HTMLElement) {
    this.el.className = 'system-card';
    this.el.setAttribute('aria-live', 'polite');
    root.append(this.el, this.passage);
  }

  enter(from: string, to: string): void {
    this.hide();
    this.passage.replaceChildren(h('div', {}, from, icon('arrow'), h('strong', {}, to)),
      h('div', { className: 'transit-bar' }, this.progress));
    this.advance(0);
  }

  advance(fraction: number) {
    this.progress.style.transform = 'scaleX(' + Math.min(fraction, 1) + ')';
  }

  show(def: SystemDef, note = ''): void {
    const faction = FACTIONS[def.faction];
    const name = document.createElement('strong'), owner = document.createElement('small'), line = document.createElement('p');
    name.textContent = def.name;
    owner.textContent = faction?.name ?? 'Unclaimed';
    owner.style.color = faction?.color ?? '';
    line.textContent = note ? `${def.blurb} ${note}` : def.blurb;
    this.el.replaceChildren(owner, name, line);
    this.el.classList.remove('show');
    void this.el.offsetWidth;
    this.el.classList.add('show');
  }

  hide(): void {
    this.el.classList.remove('show');
  }
}
