import type { Line } from '../sim/campaign';
import type { StationDef } from '../sim/types';
import { h } from './elements';
import { icon } from './icons';

// Left to right, top to bottom in contacts.webp. Never put a face on an
// unidentified transmission or on a copy of the player.
const portraits = new Map([
  ['Marta Quell', 0], ['Dace', 1], ['Ines Varga', 2], ['Dr. Ilse Moraine', 3],
  ['Ada Wren', 4], ['Mr. Teller', 5], ['Director Vey', 6], ['Dr. Sefa Okon', 7],
  ['Woman in a Directorate flight suit', 8], ['Pell', 9], ['Archive clerk', 10], ['Oren Hask', 11],
  ['Bartender', 12], ['Cook', 13], ['Lane tech', 14], ['Smuggler', 15],
]);

function tile(el: HTMLElement, index: number, columns: number) {
  const x = (index % columns) / (columns - 1);
  const y = Math.floor(index / columns) / 3;
  el.style.backgroundPosition = `${x * 100}% ${y * 100}%`;
  return el;
}

export function portrait(who: string) {
  const index = portraits.get(who.split(',')[0]);
  return index === undefined ? null : tile(h('span', { className: 'portrait', ariaHidden: 'true' }), index, 4);
}

/** Keep separate paragraphs and signal effects, with one byline per speaker. */
export function dialogue(lines: Line[]) {
  const parts: HTMLElement[] = [];
  for (const [i, line] of lines.entries()) {
    const prev = lines[i - 1];
    if (!prev || prev.who !== line.who || prev.fx !== line.fx) {
      const partsOfName = line.who.split(', ');
      const name = partsOfName.shift()!;
      const credit = h('cite', {}, name, partsOfName.length ? h('small', {}, partsOfName.join(', ')) : null);
      const face = portrait(line.who);
      const quote = h('blockquote', { className: line.fx ? 'eerie' : '' }, face, credit);
      if (face) quote.classList.add('identified');
      parts.push(quote);
    }
    parts[parts.length - 1].append(h('p', {}, line.text));
  }
  return parts;
}

// Group the panoramas by travel region. Only the current sheet is displayed.
const venues = {
  harbors: ['low-harbor', 'cutters-yard', 'tam-outpost', 'farrow-relay', 'saint-brannoc', 'concord-spire', 'vellum-gardens', 'ringside'],
  frontier: ['rook-hollow', 'saltmarsh-still', 'corvane-deep', 'grindstone', 'haymarket', 'tidewater', 'fort-aurelian', 'anvil-yards'],
  'deep-space': ['triton-station', 'meridian-ring', 'tharsis-dock', 'halvorsen-memorial', 'lumen-station', 'parallax-observatory', 'frostline', 'the-lantern'],
};

export function barView(st: StationDef) {
  const header = h('div', { className: 'venue' }, h('h3', {}, icon('bar'), st.bar));
  for (const [area, ids] of Object.entries(venues)) {
    const index = ids.indexOf(st.id);
    if (index === -1) continue;
    const scene = h('div', { className: 'panorama ' + area, ariaHidden: 'true' });
    header.prepend(tile(scene, index, 2));
    break;
  }
  return header;
}
