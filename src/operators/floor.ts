import { byId } from '../presenters/dom.ts';
import { mapFloor, sameFraming, validFloor, type FloorCalibration } from '../composables/floor.ts';
import type { Point, Polygon } from '../composables/geometry.ts';

const steps = ['près à gauche', 'près à droite', 'loin à droite', 'loin à gauche'];

function paint(svg: SVGSVGElement, corners: Polygon, floor?: FloorCalibration) {
  const { width, height } = svg.getBoundingClientRect();
  const pixels = ([x, y]: Point) => `${x * width},${y * height}`;
  const list = (points: Polygon) => points.map(pixels).join(' ');
  const shapes = floor && mapFloor(floor).zones;
  const outline = shapes
    ? `<polygon points="${list(shapes.wait)}" stroke-dasharray="5 5" fill="url(#floorHatch)"/>
       <polygon points="${list(shapes.play)}" fill="#ffffff15"/>`
    : `<polyline points="${list(corners)}" stroke-dasharray="4 4" fill="none"/>`;
  svg.innerHTML = `
    <defs>
      <pattern id="floorHatch" width="9" height="9" patternUnits="userSpaceOnUse">
        <path d="M-1 1L1 -1M0 9L9 0M8 10L10 8" stroke="white" stroke-opacity=".44"/>
      </pattern>
    </defs>
    <g stroke="white" stroke-width="2">${outline}</g>
    ${corners
      .map(
        ([x, y], i) => `
      <circle cx="${x * width}" cy="${y * height}" r="5" fill="#111" stroke="white" stroke-width="2"/>
      <g transform="translate(${Math.min(width - 13, Math.max(13, x * width))} ${y * height + (y * height > 40 ? -21 : 21)})">
        <circle r="11" fill="#111" stroke="white"/>
        <text y="4" fill="white" font-size="12" text-anchor="middle">${i + 1}</text>
      </g>`,
      )
      .join('')}`;
}

export function createFloor(onChange: (value?: FloorCalibration) => void, canEdit: () => boolean) {
  const preview = byId('cameraPreview', HTMLCanvasElement);
  const cameraHint = byId('cameraHint');
  const svg = byId('floorMap', SVGSVGElement);
  const controls = byId('floorTools');
  const edit = byId('floorEdit', HTMLButtonElement);
  const hint = byId('floorHint');
  const undo = byId('floorUndo', HTMLButtonElement);
  const apply = byId('floorApply', HTMLButtonElement);
  const near = byId('floorNear', HTMLInputElement);
  const far = byId('floorFar', HTMLInputElement);
  const target = byId('floorTarget', HTMLInputElement);
  const limit = byId('floorLimit', HTMLInputElement);
  const aspect = () => preview.width / preview.height;
  let saved: FloorCalibration | undefined;
  let draft: FloorCalibration | undefined;
  let zoned = false;
  let available = false;

  function message(text: string, error = false) {
    hint.textContent = text;
    hint.toggleAttribute('data-error', error);
  }

  function render() {
    const active = available && (draft ?? saved);
    const live = cameraHint.hidden;
    controls.hidden = !available;
    byId('zones', SVGSVGElement).toggleAttribute('hidden', !zoned || !!active);
    byId('zoneTools').hidden = !zoned || !!active;
    svg.toggleAttribute('hidden', !active);
    svg.toggleAttribute('data-edit', !!draft);
    edit.hidden = !!draft;
    edit.disabled = !live;
    edit.textContent = saved ? 'Recalibrer' : 'Calibrer en mètres';
    byId('floorDraft').hidden = byId('floorActions').hidden = !draft;
    byId('floorActive').hidden = !active || !!draft;
    if (!active) {
      message(live ? '' : 'Active la caméra pour placer les repères.');
      return;
    }
    const matches = sameFraming(active, aspect());
    const valid = validFloor(active);
    undo.disabled = !active.corners.length;
    apply.disabled = !live || !valid || !matches;
    paint(svg, active.corners, valid && matches ? active : undefined);
    if (!live) return message('Active la caméra pour vérifier les repères.');
    if (!matches) return message('Format différent. Lecture suspendue. Recalibre la caméra.', true);
    if (!draft) {
      message(
        `Distance estimée de ${active.near.toLocaleString('fr')} à ${active.far.toLocaleString('fr')} m. Attente dans les rayures. Recalibre si la caméra bouge.`,
      );
    } else if (!(draft.near >= 0 && draft.near < draft.threshold && draft.threshold < draft.far)) {
      message('Le seuil doit être entre les deux distances. La première doit être positive ou nulle.', true);
    } else if (draft.corners.length < 4) {
      message(`Point ${draft.corners.length + 1} sur 4 · Touche le repère ${steps[draft.corners.length]}.`);
    } else {
      message(
        valid
          ? 'Vérifie le contour. Le nouveau réglage prend effet avec Appliquer.'
          : 'Repères trop proches ou mal ordonnés. Retire le dernier point et replace-le.',
        !valid,
      );
    }
  }

  function cancel() {
    draft = undefined;
    render();
  }

  edit.onclick = () => {
    if (!canEdit()) return message('Valide ou annule le tracé en cours.', true);
    draft = {
      near: saved?.near ?? 1,
      far: saved?.far ?? 4,
      threshold: saved?.threshold ?? 2,
      aspect: aspect(),
      corners: [],
    };
    near.valueAsNumber = draft.near;
    far.valueAsNumber = draft.far;
    target.valueAsNumber = draft.threshold;
    render();
  };
  function updateDistances() {
    if (!draft) return;
    draft.near = near.valueAsNumber;
    draft.far = far.valueAsNumber;
    draft.threshold = target.valueAsNumber;
    render();
  }
  for (const field of [near, far, target]) field.oninput = updateDistances;
  svg.addEventListener('pointerdown', event => {
    if (!draft || !event.isPrimary || event.button !== 0 || draft.corners.length >= 4) return;
    const rect = svg.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) draft.corners.push([x, y]);
    render();
  });
  undo.onclick = () => {
    draft?.corners.pop();
    render();
  };
  byId('floorCancel').onclick = cancel;
  apply.onclick = () => {
    if (!draft || !validFloor(draft) || !cameraHint.hidden || !sameFraming(draft, aspect())) return;
    const next = draft;
    draft = undefined;
    onChange(next);
  };
  limit.onkeydown = event => {
    if (event.key === 'Enter') limit.blur();
  };
  limit.onchange = () => {
    if (!saved) return;
    const next = { ...saved, threshold: limit.valueAsNumber };
    if (validFloor(next)) onChange(next);
    else {
      limit.valueAsNumber = saved.threshold;
      message('Seuil conservé. Entre une valeur comprise entre les deux rangées.', true);
    }
  };
  byId('floorManual').onclick = () => onChange();
  new ResizeObserver(render).observe(svg);
  const observer = new MutationObserver(render);
  observer.observe(preview, { attributes: true, attributeFilter: ['width', 'height'] });
  observer.observe(cameraHint, { attributes: true, attributeFilter: ['hidden'] });
  return {
    update(usesZones: boolean, feet: boolean, floor?: FloorCalibration) {
      zoned = usesZones;
      available = zoned && feet;
      if (!available || saved !== floor) draft = undefined;
      if (floor && saved !== floor) limit.valueAsNumber = floor.threshold;
      saved = floor;
      render();
    },
    cancel,
    get pending() {
      return !!draft;
    },
  };
}
