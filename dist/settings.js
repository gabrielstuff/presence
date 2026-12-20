import { defaults, mediaLabels, mixes, parseConfig, ranges, storageKey } from './config.mjs';
import { defaultMode, MAX_VISITORS, modes } from './presence-policy.mjs';
import { createZones } from './zones.js';

const $ = id => document.getElementById(id);
const mobile =
  navigator.userAgentData?.mobile === true || matchMedia('(pointer: coarse) and (hover: none)').matches;

function load() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) return parseConfig(saved);
  } catch {
    $('configNote').textContent = 'Réglages locaux indisponibles. Utilise l’export JSON.';
  }
  return defaults(defaultMode(mobile));
}

export function createSettings({ onChange, onFiles }) {
  let config = load();
  const zones = createZones(points => {
    Object.assign(config, points);
    save('zones');
  });
  const selected = new Set();
  const rows = {};

  function save(key) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(config));
      $('saved').textContent = 'Enregistré sur cet appareil';
    } catch {
      $('saved').textContent = 'Sauvegarde locale indisponible';
    }
    onChange(key);
  }

  for (const [id, mode] of Object.entries(modes)) $('mode').add(new Option(mode.label, id));
  for (const [id, label] of Object.entries(mixes)) $('mix').add(new Option(label, id));
  $('restart').add(new Option('Depuis le début', 'true'));
  $('restart').add(new Option('Au dernier instant', 'false'));

  function setMode(id) {
    config.mode = id;
    zones.cancel();
    refresh();
    save('mode');
  }

  $('mode').onchange = () => setMode($('mode').value);
  $('useZones').onchange = () => setMode($('useZones').checked ? 'installation' : defaultMode(mobile));
  for (const [id, delta] of [
    ['minus', -1],
    ['plus', 1],
  ]) {
    $(id).onclick = () => {
      config.crowd += delta;
      refresh();
      save('crowd');
    };
  }
  for (const [key, def] of Object.entries(ranges)) {
    const label = document.createElement('label');
    label.htmlFor = key;
    label.textContent = def.label;
    const out = document.createElement('output');
    out.id = key + 'Value';
    label.append(out);
    const input = document.createElement('input');
    Object.assign(input, { id: key, type: 'range', min: def.min, max: def.max, step: def.step ?? 1 });
    $(def.section).append(label, input);
    input.oninput = () => {
      config.settings[key] = input.valueAsNumber;
      if (key === 'group') config.settings.solo = Math.max(config.settings.solo, input.valueAsNumber);
      if (key === 'solo') config.settings.group = Math.min(config.settings.group, input.valueAsNumber);
      refresh();
      save(key);
    };
  }
  for (const key of ['loop', 'mix', 'restart']) {
    $(key).onchange = () => {
      const el = $(key);
      config.settings[key] = key === 'loop' ? el.checked : key === 'restart' ? el.value === 'true' : el.value;
      save(key);
    };
  }

  function choose(kind, files) {
    config.media[kind] = files.map(f => f.name);
    if (files.length) selected.add(kind);
    else selected.delete(kind);
    refresh();
    save('media');
    onFiles(kind, files);
  }

  for (const [kind, label] of Object.entries(mediaLabels)) {
    const input = $(kind === 'film' ? 'file' : kind);
    const row = document.createElement('div');
    row.className = 'medium';
    row.innerHTML = '<button><span></span><small></small></button><button class="remove">×</button>';
    const [pick, remove] = row.children;
    pick.firstChild.textContent = label;
    remove.setAttribute('aria-label', 'Retirer · ' + label);
    pick.onclick = () => input.click();
    remove.onclick = () => choose(kind, []);
    input.onchange = () => {
      if (input.files.length) choose(kind, [...input.files]);
      input.value = '';
    };
    $('media').append(row);
    rows[kind] = { detail: pick.lastChild, remove };
  }
  $('choose').onclick = () => $('file').click();

  function refresh() {
    const mode = modes[config.mode];
    const zoned = !!mode.usesZones;
    $('mode').value = config.mode;
    $('modeHint').textContent = mode.hint;
    $('useZones').checked = zoned;
    $('angleSettings').hidden = !mode.usesAngle;
    for (const id of ['zones', 'zoneTools', 'crowdSettings', 'rhythm'])
      $(id).toggleAttribute('hidden', !zoned);
    zones.update(config);
    $('crowd').value = config.crowd;
    $('minus').disabled = config.crowd <= 2;
    $('plus').disabled = config.crowd >= MAX_VISITORS;
    const s = config.settings;
    $('crowdHint').textContent =
      'Le film atteint sa vitesse normale en ' +
      s.solo +
      ' s pour une personne, en ' +
      s.group +
      ' s à partir de ' +
      config.crowd +
      ' personnes dans la zone d’interaction.';
    for (const [key, def] of Object.entries(ranges)) {
      $(key).value = s[key];
      $(key + 'Value').value = s[key].toLocaleString('fr') + def.unit;
    }
    $('loop').checked = s.loop;
    $('mix').value = s.mix;
    $('restart').value = String(s.restart);
    for (const [kind, { detail, remove }] of Object.entries(rows)) {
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

  $('export').onclick = () => {
    const link = document.createElement('a');
    link.download = 'presence.json';
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  $('import').onclick = () => $('json').click();
  $('json').onchange = async () => {
    const file = $('json').files[0];
    if (!file) return;
    $('json').value = '';
    let next;
    try {
      if (file.size > 1024 * 1024) throw Error();
      next = parseConfig(await file.text());
    } catch {
      $('configNote').textContent = 'Fichier invalide. Les réglages actuels sont conservés.';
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
    $('configNote').textContent = 'Réglages importés. Sélectionne les fichiers marqués « Relier ».';
  };
  refresh();
  return {
    get config() {
      return config;
    },
    cancel: zones.cancel,
  };
}
