import {
  type Config,
  type MediaKind,
  defaults,
  fits,
  mediaLabels,
  mixes,
  parseConfig,
  ranges,
  restartLabels,
} from '../composables/config.ts';
import { byId } from '../presenters/dom.ts';
import {
  anchors,
  defaultMode,
  isAnchor,
  isModeId,
  MAX_VISITORS,
  type ModeId,
  modes,
} from '../composables/presence-policy.ts';
import { openSettings } from '../composables/settings-storage.ts';
import { createZones } from './zones.ts';
import { createFloor } from './floor.ts';

type Change = keyof Config['settings'] | 'zones' | 'mode' | 'crowd' | 'media';
interface SettingsEvents {
  onChange: (key: Change) => void;
  onFiles: (kind: MediaKind, files: File[]) => void;
}

const agent = 'userAgentData' in navigator ? navigator.userAgentData : undefined;
const mobile =
  (typeof agent === 'object' && agent !== null && 'mobile' in agent && agent.mobile === true) ||
  matchMedia('(pointer: coarse) and (hover: none)').matches;

export function createSettings({ onChange, onFiles }: SettingsEvents) {
  const storage = openSettings(defaults(defaultMode(mobile)));
  let config = storage.config;
  function showStatus(warning: string | null) {
    const status = byId('saved');
    status.dataset.state = warning ? 'error' : 'saved';
    status.textContent = warning ?? 'Enregistré sur cet appareil';
  }
  if (storage.warning) showStatus(storage.warning);
  const drawing = byId('zones', SVGSVGElement);
  const zones = createZones(drawing, points => {
    Object.assign(config, points);
    autosave('zones');
  });
  const floor = createFloor(
    value => {
      if (value) config.floor = value;
      else delete config.floor;
      refresh();
      autosave('zones');
    },
    () => !zones.pending,
  );

  function cancel() {
    zones.cancel();
    floor.cancel();
  }
  const selected = new Set<MediaKind>();
  const modeSelect = byId('mode', HTMLSelectElement);
  const zoneSwitch = byId('useZones', HTMLInputElement);
  const anchor = byId('anchor', HTMLSelectElement);
  const loop = byId('loop', HTMLInputElement);
  const fit = byId('fit', HTMLSelectElement);
  const mix = byId('mix', HTMLSelectElement);
  const restart = byId('restart', HTMLSelectElement);

  function persist(): boolean {
    const warning = storage.save(config);
    showStatus(warning);
    return warning === null;
  }

  function autosave(key: Change) {
    persist();
    onChange(key);
  }

  function save(): boolean {
    if (!zones.pending && !floor.pending) return persist();
    showStatus('Valide ou annule le tracé avant d’enregistrer.');
    return false;
  }

  for (const [id, mode] of Object.entries(modes)) modeSelect.add(new Option(mode.label, id));
  for (const [id, label] of anchors) anchor.add(new Option(label, id));
  for (const [id, label] of fits) fit.add(new Option(label, id));
  for (const [id, label] of mixes) mix.add(new Option(label, id));
  restart.add(new Option(restartLabels[0], 'true'));
  restart.add(new Option(restartLabels[1], 'false'));

  function setMode(id: ModeId) {
    config.mode = id;
    cancel();
    refresh();
    autosave('mode');
  }

  modeSelect.onchange = () => {
    if (isModeId(modeSelect.value)) setMode(modeSelect.value);
  };
  zoneSwitch.onchange = () => setMode(zoneSwitch.checked ? 'installation' : defaultMode(mobile));
  anchor.onchange = () => {
    if (!isAnchor(anchor.value)) return;
    config.settings.anchor = anchor.value;
    refresh();
    autosave('anchor');
  };
  for (const [id, delta] of [
    ['minus', -1],
    ['plus', 1],
  ] as const) {
    byId(id).onclick = () => {
      config.crowd += delta;
      refresh();
      autosave('crowd');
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
      autosave(key);
    };
    return { key, input, out, unit };
  });
  loop.onchange = () => {
    config.settings.loop = loop.checked;
    autosave('loop');
  };
  fit.onchange = () => {
    const choice = fits.find(([key]) => key === fit.value);
    if (!choice) return;
    config.settings.fit = choice[0];
    autosave('fit');
  };
  mix.onchange = () => {
    const choice = mixes.find(([key]) => key === mix.value);
    if (!choice) return;
    config.settings.mix = choice[0];
    autosave('mix');
  };
  restart.onchange = () => {
    config.settings.restart = restart.value === 'true';
    autosave('restart');
  };

  function choose(kind: MediaKind, files: File[]) {
    config.media[kind] = files.map(f => f.name);
    if (files.length) selected.add(kind);
    else selected.delete(kind);
    refresh();
    autosave('media');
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

  function refresh() {
    const mode = modes[config.mode];
    const zoned = !!mode.usesZones;
    const s = config.settings;
    modeSelect.value = config.mode;
    anchor.value = s.anchor;
    const point = zoned ? anchors.find(([id]) => id === s.anchor) : undefined;
    byId('modeHint').textContent = point?.[2] ?? mode.hint;
    byId('ceilingTools').hidden = !zoned || s.anchor !== 'overhead';
    zoneSwitch.checked = zoned;
    byId('angleSettings').hidden = !mode.usesAngle;
    floor.update(zoned, s.anchor === 'feet', config.floor);
    for (const id of ['anchorSettings', 'crowdSettings', 'rhythm', 'stabilityTools'])
      byId(id).hidden = !zoned;
    zones.update(config);
    byId('crowd', HTMLOutputElement).value = String(config.crowd);
    byId('minus', HTMLButtonElement).disabled = config.crowd <= 2;
    byId('plus', HTMLButtonElement).disabled = config.crowd >= MAX_VISITORS;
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
    fit.value = s.fit;
    mix.value = s.mix;
    restart.value = String(s.restart);
    for (const { kind, detail, remove } of rows) {
      const names = config.media[kind];
      const name = names.length > 1 ? names.length + ' pistes' : names[0];
      detail.textContent = name
        ? (selected.has(kind) ? '' : 'Relier · ') + name
        : kind === 'film'
          ? 'Remplacer'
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
    cancel();
    for (const kind of selected) {
      if (JSON.stringify(previous.media[kind]) === JSON.stringify(config.media[kind])) continue;
      selected.delete(kind);
      onFiles(kind, []);
    }
    refresh();
    if (previous.mode !== config.mode) autosave('mode');
    else if (previous.settings.anchor !== config.settings.anchor) autosave('anchor');
    else autosave('zones');
    byId('configNote').textContent = 'Réglages importés. Sélectionne les fichiers marqués « Relier ».';
  };
  refresh();
  return {
    get config() {
      return config;
    },
    cancel,
    save,
  };
}
