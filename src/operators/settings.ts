import {
  type Config,
  type MediaKind,
  defaults,
  mediaLabels,
  mixes,
  parseConfig,
  ranges,
  restartLabels,
  storageKey,
} from '../composables/config.ts';
import { byId } from '../presenters/dom.ts';
import { defaultMode, isModeId, MAX_VISITORS, type ModeId, modes } from '../composables/presence-policy.ts';
import { createZones } from './zones.ts';

type Change = keyof Config['settings'] | 'zones' | 'mode' | 'crowd' | 'media';
interface SettingsEvents {
  onChange: (key: Change) => void;
  onFiles: (kind: MediaKind, files: File[]) => void;
}

const agent = 'userAgentData' in navigator ? navigator.userAgentData : undefined;
const mobile =
  (typeof agent === 'object' && agent !== null && 'mobile' in agent && agent.mobile === true) ||
  matchMedia('(pointer: coarse) and (hover: none)').matches;

function load() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) return parseConfig(saved);
  } catch {
    byId('configNote').textContent = 'Réglages locaux indisponibles. Utilise l’export JSON.';
  }
  return defaults(defaultMode(mobile));
}

export function createSettings({ onChange, onFiles }: SettingsEvents) {
  let config = load();
  const drawing = byId('zones', SVGSVGElement);
  const zones = createZones(drawing, points => {
    Object.assign(config, points);
    save('zones');
  });
  const selected = new Set<MediaKind>();
  const modeSelect = byId('mode', HTMLSelectElement);
  const zoneSwitch = byId('useZones', HTMLInputElement);
  const loop = byId('loop', HTMLInputElement);
  const mix = byId('mix', HTMLSelectElement);
  const restart = byId('restart', HTMLSelectElement);

  function save(key: Change) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(config));
      byId('saved').textContent = 'Enregistré sur cet appareil';
    } catch {
      byId('saved').textContent = 'Sauvegarde locale indisponible';
    }
    onChange(key);
  }

  for (const [id, mode] of Object.entries(modes)) modeSelect.add(new Option(mode.label, id));
  for (const [id, label] of mixes) mix.add(new Option(label, id));
  restart.add(new Option(restartLabels[0], 'true'));
  restart.add(new Option(restartLabels[1], 'false'));

  function setMode(id: ModeId) {
    config.mode = id;
    zones.cancel();
    refresh();
    save('mode');
  }

  modeSelect.onchange = () => {
    if (isModeId(modeSelect.value)) setMode(modeSelect.value);
  };
  zoneSwitch.onchange = () => setMode(zoneSwitch.checked ? 'installation' : defaultMode(mobile));
  for (const [id, delta] of [
    ['minus', -1],
    ['plus', 1],
  ] as const) {
    byId(id).onclick = () => {
      config.crowd += delta;
      refresh();
      save('crowd');
    };
  }
  const sliders = ranges.map(({ key, label: title, min, max, step, unit, section }) => {
    const label = document.createElement('label');
    label.htmlFor = key;
    label.textContent = title;
    const out = document.createElement('output');
    out.id = key + 'Value';
    label.append(out);
    const input = document.createElement('input');
    Object.assign(input, { id: key, type: 'range', min, max, step });
    byId(section).append(label, input);
    input.oninput = () => {
      config.settings[key] = input.valueAsNumber;
      if (key === 'group') config.settings.solo = Math.max(config.settings.solo, input.valueAsNumber);
      if (key === 'solo') config.settings.group = Math.min(config.settings.group, input.valueAsNumber);
      refresh();
      save(key);
    };
    return { key, input, out, unit };
  });
  loop.onchange = () => {
    config.settings.loop = loop.checked;
    save('loop');
  };
  mix.onchange = () => {
    const choice = mixes.find(([key]) => key === mix.value);
    if (!choice) return;
    config.settings.mix = choice[0];
    save('mix');
  };
  restart.onchange = () => {
    config.settings.restart = restart.value === 'true';
    save('restart');
  };

  function choose(kind: MediaKind, files: File[]) {
    config.media[kind] = files.map(f => f.name);
    if (files.length) selected.add(kind);
    else selected.delete(kind);
    refresh();
    save('media');
    onFiles(kind, files);
  }

  const rows = mediaLabels.map(([kind, label]) => {
    const input = byId(kind === 'film' ? 'file' : kind, HTMLInputElement);
    const row = document.createElement('div');
    row.className = 'medium';
    const pick = document.createElement('button');
    const title = document.createElement('span');
    const detail = document.createElement('small');
    title.textContent = label;
    pick.append(title, detail);
    const remove = document.createElement('button');
    remove.className = 'remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Retirer · ' + label);
    row.append(pick, remove);
    pick.onclick = () => input.click();
    remove.onclick = () => choose(kind, []);
    input.onchange = () => {
      if (input.files?.length) choose(kind, [...input.files]);
      input.value = '';
    };
    byId('media').append(row);
    return { kind, detail, remove };
  });
  byId('choose').onclick = () => byId('file').click();

  function refresh() {
    const mode = modes[config.mode];
    const zoned = !!mode.usesZones;
    modeSelect.value = config.mode;
    byId('modeHint').textContent = mode.hint;
    zoneSwitch.checked = zoned;
    byId('angleSettings').hidden = !mode.usesAngle;
    drawing.toggleAttribute('hidden', !zoned);
    for (const id of ['zoneTools', 'crowdSettings', 'rhythm']) byId(id).hidden = !zoned;
    zones.update(config);
    byId('crowd', HTMLOutputElement).value = String(config.crowd);
    byId('minus', HTMLButtonElement).disabled = config.crowd <= 2;
    byId('plus', HTMLButtonElement).disabled = config.crowd >= MAX_VISITORS;
    const s = config.settings;
    byId('crowdHint').textContent =
      'Le film atteint sa vitesse normale en ' +
      s.solo +
      ' s pour une personne, en ' +
      s.group +
      ' s à partir de ' +
      config.crowd +
      ' personnes dans la zone d’interaction.';
    for (const { key, input, out, unit } of sliders) {
      input.valueAsNumber = s[key];
      out.value = s[key].toLocaleString('fr') + unit;
    }
    loop.checked = s.loop;
    mix.value = s.mix;
    restart.value = String(s.restart);
    for (const { kind, detail, remove } of rows) {
      const names = config.media[kind];
      const name = names.length > 1 ? names.length + ' pistes' : names[0];
      detail.textContent = name
        ? (selected.has(kind) ? '' : 'Relier · ') + name
        : kind === 'film'
          ? 'Dérive · Remplacer ↗'
          : 'Ajouter +';
      detail.title = names.join('\n');
      remove.hidden = !name;
    }
  }

  byId('export').onclick = () => {
    const link = document.createElement('a');
    link.download = 'presence.json';
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  const json = byId('json', HTMLInputElement);
  byId('import').onclick = () => json.click();
  json.onchange = async () => {
    const file = json.files?.[0];
    if (!file) return;
    json.value = '';
    let next: Config;
    try {
      if (file.size > 1024 * 1024) throw Error();
      next = parseConfig(await file.text());
    } catch {
      byId('configNote').textContent = 'Fichier invalide. Les réglages actuels sont conservés.';
      return;
    }
    const previous = config;
    config = next;
    zones.cancel();
    for (const kind of selected) {
      if (JSON.stringify(previous.media[kind]) === JSON.stringify(config.media[kind])) continue;
      selected.delete(kind);
      onFiles(kind, []);
    }
    refresh();
    save(previous.mode === config.mode ? 'zones' : 'mode');
    byId('configNote').textContent = 'Réglages importés. Sélectionne les fichiers marqués « Relier ».';
  };
  refresh();
  return {
    get config() {
      return config;
    },
    cancel: zones.cancel,
  };
}
