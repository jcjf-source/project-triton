import { icon, type Icon } from './icons';

export type Child = Node | string | null | false;

/** Tiny element helper. Strings always become text nodes, never HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.filter((k): k is Node | string => !!k));
  return el;
}

export function tool(name: Icon, label: string, onclick: () => void) {
  return h('button', { className: 'tool', type: 'button', title: label, ariaLabel: label, onclick }, icon(name));
}

export function downloadFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = h('a', { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export const PAINTS = [
  ['Harbor orange', '#e0762f'], ['Signal yellow', '#e3bd3a'], ['Verge teal', '#2f9c95'],
  ['Company blue', '#3f6fd0'], ['Old rose', '#c25b72'], ['Bone', '#d9d4c5'],
] as const;
