import type { SceneChoice } from './docking';

export type ControlMode = 'auto' | 'touch' | 'mouse';
export interface Preferences {
  controls: ControlMode;
  swapHelm: boolean;
  volume: number;
  music: number;
  muted: boolean;
  invert: boolean;
  sensitivity: number;
  assist: boolean;
  calm: boolean;
  /** Docking and launch scenes. */
  scenes: SceneChoice;
}

const KEY = 'triton.options';

export function readOptions(text: string | null): Preferences {
  const options: Preferences = { controls: 'auto', swapHelm: false, volume: .7, music: .45, muted: false, invert: false, sensitivity: 1, assist: true, calm: false, scenes: 'auto' };
  try {
    const o = JSON.parse(text ?? 'null');
    if (!o) return options;
    if (o.controls === 'mouse' || o.controls === 'touch') options.controls = o.controls;
    if (['full', 'short', 'off'].includes(o.scenes)) options.scenes = o.scenes;
    if (Number.isFinite(o.volume)) options.volume = Math.max(0, Math.min(1, o.volume));
    if (Number.isFinite(o.music)) options.music = Math.max(0, Math.min(1, o.music));
    if (Number.isFinite(o.sensitivity)) options.sensitivity = Math.max(.5, Math.min(1.8, o.sensitivity));
    for (const k of ['muted','invert','assist','calm','swapHelm'] as const) if (typeof o[k] === 'boolean') options[k] = o[k];
  } catch { /* fall back to defaults */ }
  return options;
}

export function loadOptions(): Preferences {
  try { return readOptions(localStorage.getItem(KEY)); } catch { return readOptions(null); }
}

export function storeOptions(o: Preferences): void {
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* session only */ }
}
