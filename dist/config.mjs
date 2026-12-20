import { validPolygon } from './geometry.mjs';
import { MAX_VISITORS, modes } from './presence-policy.mjs';

export const ranges = {
  angle: { label: 'Tolérance du visage', min: 5, max: 60, initial: 25, unit: '°', section: 'angleSettings' },
  speed: { label: 'Vitesse initiale', min: 10, max: 100, initial: 10, unit: ' %', section: 'rhythm' },
  solo: { label: 'Accélération en solo', min: 1, max: 180, initial: 18, unit: ' s', section: 'rhythm' },
  group: { label: 'Accélération en groupe', min: 1, max: 180, initial: 6, unit: ' s', section: 'rhythm' },
  pause: {
    label: 'Délai avant pause',
    min: 0,
    max: 10,
    initial: 0.8,
    step: 0.1,
    unit: ' s',
    section: 'timing',
  },
};
export const mixes = {
  alternate: 'Alterner à chaque entrée',
  both: 'Superposer',
  voice: 'Voix seule',
  bass: 'Contrebasses seules',
};
export const mediaLabels = { film: 'Vidéo', voice: 'Voix', bass: 'Contrebasses' };
export const storageKey = 'presence.atelier.v1';

export function defaults(mode) {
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
      ...Object.fromEntries(Object.entries(ranges).map(([id, r]) => [id, r.initial])),
      mix: 'alternate',
      restart: true,
      loop: true,
    },
    media: { film: [], voice: [], bass: [] },
  };
}

// Read only known fields. The first workshop mockup used French labels for two choices.
export function parseConfig(text) {
  const { version, mode = 'installation', wait, play, crowd, settings, media } = JSON.parse(text);
  function check(condition) {
    if (!condition) throw Error('Configuration Présence invalide.');
  }
  check(version === 1 && typeof mode === 'string' && Object.hasOwn(modes, mode));
  check(validPolygon(wait) && validPolygon(play));
  check(Number.isInteger(crowd) && crowd >= 2 && crowd <= MAX_VISITORS);
  const config = defaults(mode);
  for (const [id, { min, max, step = 1 }] of Object.entries(ranges)) {
    const n = settings[id] === undefined ? config.settings[id] : settings[id];
    check(Number.isFinite(n) && n >= min && n <= max && Math.abs(n / step - Math.round(n / step)) < 1e-6);
    config.settings[id] = n;
  }
  check(config.settings.group <= config.settings.solo);
  const mix = Object.keys(mixes).find(key => key === settings.mix || mixes[key] === settings.mix);
  check(mix);
  config.settings.mix = mix;
  const restart = settings.restart;
  check(typeof restart === 'boolean' || ['Depuis le début', 'Au dernier instant'].includes(restart));
  config.settings.restart = restart === true || restart === 'Depuis le début';
  check(settings.loop === undefined || typeof settings.loop === 'boolean');
  config.settings.loop = settings.loop ?? true;
  for (const kind of Object.keys(mediaLabels)) {
    const names = media[kind];
    check(Array.isArray(names) && (kind === 'bass' || names.length <= 1));
    check(names.every(name => typeof name === 'string' && name.length > 0 && name.length <= 512));
    config.media[kind] = names;
  }
  return { ...config, wait, play, crowd };
}
