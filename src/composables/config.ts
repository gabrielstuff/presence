import { validPolygon, type Zones } from './geometry.ts';
import { validFloor, type FloorCalibration } from './floor.ts';
import {
  type Anchor,
  defaultAnchor,
  isAnchor,
  isModeId,
  MAX_VISITORS,
  type ModeId,
} from './presence-policy.ts';

export const ranges = [
  {
    key: 'angle',
    label: 'Tolérance du visage',
    min: 5,
    max: 60,
    initial: 25,
    step: 1,
    unit: '°',
    section: 'angleSettings',
  },
  {
    key: 'speed',
    label: 'Vitesse initiale',
    min: 10,
    max: 100,
    initial: 10,
    step: 1,
    unit: ' %',
    section: 'rhythm',
  },
  {
    key: 'solo',
    label: 'Accélération en solo',
    min: 1,
    max: 180,
    initial: 18,
    step: 1,
    unit: ' s',
    section: 'rhythm',
  },
  {
    key: 'group',
    label: 'Accélération en groupe',
    min: 1,
    max: 180,
    initial: 6,
    step: 1,
    unit: ' s',
    section: 'rhythm',
  },
  {
    key: 'stability',
    label: 'Stabilité avant lecture',
    min: 0,
    max: 5,
    initial: 1,
    step: 0.1,
    unit: ' s',
    section: 'stabilitySettings',
  },
  {
    key: 'pause',
    label: 'Délai avant pause',
    min: 0,
    max: 10,
    initial: 0.8,
    step: 0.1,
    unit: ' s',
    section: 'timing',
  },
] as const;
export const fits = [
  ['cover', 'Remplir l’écran'],
  ['contain', 'Image entière'],
] as const;
export const mixes = [
  ['alternate', 'Alterner à chaque entrée'],
  ['both', 'Superposer'],
  ['voice', 'Voix seule'],
  ['bass', 'Contrebasses seules'],
] as const;
export const mediaLabels = [
  ['film', 'Vidéo'],
  ['voice', 'Voix'],
  ['bass', 'Contrebasses'],
] as const;
export const restartLabels = ['Depuis le début', 'Au dernier instant'] as const;
export const storageKey = 'presence.atelier.v1';

type RangeValues = Record<(typeof ranges)[number]['key'], number>;
export type MediaKind = (typeof mediaLabels)[number][0];
export type Mix = (typeof mixes)[number][0];
export interface Config extends Zones {
  floor?: FloorCalibration;
  version: 1;
  mode: ModeId;
  crowd: number;
  settings: RangeValues & {
    anchor: Anchor;
    mix: Mix;
    restart: boolean;
    loop: boolean;
    fit: (typeof fits)[number][0];
  };
  media: Record<MediaKind, string[]>;
}

function validRanges(values: Record<string, unknown>): values is RangeValues {
  return ranges.every(({ key, min, max, step }) => {
    const n = values[key];
    return (
      typeof n === 'number' &&
      Number.isFinite(n) &&
      n >= min &&
      n <= max &&
      Math.abs(n / step - Math.round(n / step)) < 1e-6
    );
  });
}

function readRanges(settings: Record<string, unknown>): RangeValues {
  const values = Object.fromEntries(
    ranges.map(({ key, initial }) => [key, settings[key] === undefined ? initial : settings[key]]),
  );
  check(validRanges(values));
  return values;
}

const initialRanges = readRanges({});

export function defaults(mode: ModeId): Config {
  return {
    version: 1,
    mode,
    crowd: 3,
    wait: [
      [0.13, 0.45],
      [0.32, 0.45],
      [0.24, 0.85],
      [0.045, 0.85],
    ],
    play: [
      [0.39, 0.42],
      [0.79, 0.42],
      [0.95, 0.9],
      [0.285, 0.9],
    ],
    settings: {
      ...initialRanges,
      anchor: defaultAnchor,
      mix: 'alternate',
      restart: true,
      loop: true,
      fit: 'cover',
    },
    media: { film: [], voice: [], bass: [] },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFileList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(name => typeof name === 'string' && name.length > 0 && name.length <= 512)
  );
}

function check(condition: unknown): asserts condition {
  if (!condition) throw Error('Configuration Présence invalide.');
}

// Read only known fields. The first workshop mockup used French labels for two choices.
export function parseConfig(text: string): Config {
  const data: unknown = JSON.parse(text);
  check(isRecord(data));
  const { version, mode = 'installation', wait, play, crowd, settings, media } = data;
  check(version === 1 && isModeId(mode));
  check(validPolygon(wait) && validPolygon(play));
  check(typeof crowd === 'number' && Number.isInteger(crowd) && crowd >= 2 && crowd <= MAX_VISITORS);
  check(isRecord(settings) && isRecord(media));
  const config = defaults(mode);
  if (data.floor !== undefined) {
    check(validFloor(data.floor));
    const { near, far, threshold, corners, aspect } = data.floor;
    config.floor = { near, far, threshold, corners, aspect };
  }
  Object.assign(config.settings, readRanges(settings));
  check(config.settings.group <= config.settings.solo);
  if (settings.anchor !== undefined) {
    check(isAnchor(settings.anchor));
    config.settings.anchor = settings.anchor;
  }
  const mix = mixes.find(([key, label]) => key === settings.mix || label === settings.mix);
  check(mix);
  config.settings.mix = mix[0];
  const restart = settings.restart;
  check(typeof restart === 'boolean' || restart === restartLabels[0] || restart === restartLabels[1]);
  config.settings.restart = restart === true || restart === restartLabels[0];
  check(settings.loop === undefined || typeof settings.loop === 'boolean');
  config.settings.loop = settings.loop ?? true;
  if (settings.fit !== undefined) {
    const fit = fits.find(([key]) => key === settings.fit);
    check(fit);
    config.settings.fit = fit[0];
  }
  for (const [kind] of mediaLabels) {
    const names = media[kind];
    check(isFileList(names) && (kind === 'bass' || names.length <= 1));
    config.media[kind] = names;
  }
  return { ...config, wait, play, crowd };
}
