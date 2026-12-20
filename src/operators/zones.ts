import { byId } from '../presenters/dom.ts';
import {
  contains,
  MAX_POINTS,
  polygonError,
  translatePolygon,
  zoneNames,
  type Polygon,
  type Zones,
} from '../composables/geometry.ts';

type Problem = ReturnType<typeof polygonError>;
interface Drag {
  id: number;
  points: Polygon;
  index: number | null; // No vertex selected means the entire zone moves.
  start: Polygon;
  x: number;
  y: number;
}

const messages: Record<NonNullable<Problem>, string> = {
  count: 'Touche au moins trois coins dans l’ordre.',
  bounds: 'Place les points dans le cadre.',
  duplicate: 'Écarte les points superposés.',
  crossing: 'Déplace un point pour éviter le croisement.',
  area: 'Agrandis la zone.',
};

function clamp(value: number) {
  return Math.round(Math.max(0, Math.min(1, value)) * 10000) / 10000;
}

function samePoints(a: Polygon, b: Polygon) {
  return a.length === b.length && a.every(([x, y], i) => b[i][0] === x && b[i][1] === y);
}

export function createZones(svg: SVGSVGElement, onChange: (zones: Zones) => void) {
  const buttons = { wait: byId('editWait', HTMLButtonElement), play: byId('editPlay', HTMLButtonElement) };
  const actions = byId('zoneActions');
  const swap = byId('swapZones', HTMLButtonElement);
  const redraw = byId('redraw', HTMLButtonElement);
  const undo = byId('undoPoint', HTMLButtonElement);
  const finish = byId('finishDraw', HTMLButtonElement);
  const tools = byId('draftTools');
  const hint = byId('zoneHint');
  let zones: Zones = { wait: [], play: [] };
  let active: keyof Zones = 'play';
  let draft: Polygon | null = null;
  let drag: Drag | null = null;

  // Draw in CSS pixels so strokes, hatching and handles retain their size on any camera.
  svg.style.touchAction = 'none';
  svg.style.userSelect = 'none';
  svg.innerHTML = `
    <defs>
      <pattern id="waitHatch" width="9" height="9" patternUnits="userSpaceOnUse">
        <path d="M-1 1L1 -1M0 9L9 0M8 10L10 8" stroke="white" stroke-opacity=".33"/>
      </pattern>
    </defs>
    <g id="zoneLayer" stroke="white" stroke-linejoin="round" stroke-width="1.5">
      <polygon fill="url(#waitHatch)" stroke-dasharray="5 5"/>
      <polygon fill="white" fill-opacity=".09"/>
      <g fill="#181818" stroke="white" stroke-width="1.5"></g>
    </g>`;
  const layer = byId('zoneLayer', SVGGElement);
  const [wait, play, handles] = layer.children;
  const shapes = { wait, play };

  function render(error?: Problem) {
    const { width, height } = svg.getBoundingClientRect();
    const points = drag?.points ?? draft ?? zones[active];
    if (width && height) {
      layer.setAttribute('transform', `scale(${1000 / width} ${1000 / height})`);
      for (const name of zoneNames) {
        const shape = shapes[name];
        const vertices = name === active ? points : zones[name];
        shape.setAttribute('points', vertices.map(([x, y]) => `${x * width},${y * height}`).join(' '));
      }
      handles.innerHTML = points
        .map(
          ([x, y], i) => `
        <g transform="translate(${x * width} ${y * height})">
          <circle r="22" fill="transparent" stroke="none"/>
          <circle r="${i === drag?.index ? 7 : 5}"/>
        </g>`,
        )
        .join('');
    }
    for (const name of zoneNames) {
      const button = buttons[name];
      button.setAttribute('aria-pressed', String(active === name));
      button.disabled = !!draft || !!drag;
    }
    actions.hidden = !!draft;
    swap.disabled = redraw.disabled = !!drag;
    tools.hidden = !draft;
    undo.disabled = !draft?.length;
    const problem = error ?? polygonError(points);
    finish.disabled = !!problem || !!drag;
    svg.style.cursor = drag ? 'grabbing' : draft ? 'crosshair' : 'default';
    layer.style.cursor = drag || draft ? 'inherit' : 'grab';
    const action = points.length === MAX_POINTS ? 'Valide le tracé.' : 'Ajoute un point ou valide.';
    const message = problem && messages[problem];
    hint.textContent = draft
      ? `${points.length} / ${MAX_POINTS} · ${message ?? action}`
      : (message ?? 'Fais glisser une zone pour la déplacer, ou un point pour modifier sa forme.');
  }

  function cancel() {
    draft = null;
    drag = null;
    render();
  }

  function update({ wait, play }: Zones) {
    if (samePoints(wait, zones.wait) && samePoints(play, zones.play)) return;
    zones = { wait, play };
    cancel();
  }

  function commit(next: Zones) {
    zones = next;
    cancel();
    onChange(zones);
  }

  for (const name of zoneNames) {
    buttons[name].addEventListener('click', () => {
      active = name;
      cancel();
    });
  }
  swap.addEventListener('click', () => {
    if (!draft && !drag) commit({ wait: zones.play, play: zones.wait });
  });
  redraw.addEventListener('click', () => {
    draft = [];
    drag = null;
    render();
  });
  undo.addEventListener('click', () => {
    drag = null;
    draft?.pop();
    render();
  });
  byId('cancelDraw').addEventListener('click', cancel);
  finish.addEventListener('click', () => {
    if (draft && !polygonError(draft)) commit({ ...zones, [active]: draft });
  });

  svg.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    const { left, top, width, height } = svg.getBoundingClientRect();
    if (!width || !height) return;
    const x = event.clientX - left;
    const y = event.clientY - top;
    const location = { x: x / width, y: y / height };
    let points = draft ?? zones[active];
    const inside = !draft && contains(points, location);
    // Keep a small zone draggable from inside, with larger touch targets outside.
    let index: number | null = null;
    let radius = event.pointerType === 'touch' && !inside ? 22 : 10;
    for (const [i, [u, v]] of points.entries()) {
      const distance = Math.hypot(u * width - x, v * height - y);
      if (distance <= radius) {
        radius = distance;
        index = i;
      }
    }
    if (index === null && draft) {
      if (points.length === MAX_POINTS) return;
      index = points.length;
      points = [...points, [clamp(location.x), clamp(location.y)]];
    } else if (index === null && !inside) {
      // In an overlap, respect the artist's selection, even for a nested zone.
      const hit = zoneNames.find(name => name !== active && contains(zones[name], location));
      if (!hit) return;
      active = hit;
      points = zones[hit];
    }
    svg.setPointerCapture(event.pointerId);
    drag = {
      id: event.pointerId,
      points: points.slice(),
      index,
      start: points,
      x: event.clientX,
      y: event.clientY,
    };
    render();
  });

  function move(event: PointerEvent, drag: Drag) {
    const { width, height } = svg.getBoundingClientRect();
    if (!width || !height) return;
    const dx = (event.clientX - drag.x) / width;
    const dy = (event.clientY - drag.y) / height;
    if (drag.index === null) {
      drag.points = translatePolygon(drag.start, dx, dy);
      return;
    }
    const [x, y] = drag.start[drag.index];
    drag.points[drag.index] = [dx ? clamp(x + dx) : x, dy ? clamp(y + dy) : y];
  }
  svg.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    move(event, drag);
    render();
  });
  svg.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    move(event, drag);
    const { points } = drag;
    drag = null;
    const error = polygonError(points);
    if (draft) draft = points;
    else if (!error && !samePoints(points, zones[active])) return commit({ ...zones, [active]: points });
    render(error);
  });
  function abortDrag(event: PointerEvent) {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    render();
  }
  svg.addEventListener('pointercancel', abortDrag);
  svg.addEventListener('lostpointercapture', abortDrag);
  new ResizeObserver(() => render()).observe(svg);
  return {
    update,
    cancel,
    get pending() {
      return draft !== null || drag !== null;
    },
  };
}
