import { byId } from '../presenters/dom.ts';
import {
  MAX_POINTS,
  polygonError,
  zoneNames,
  type Point,
  type Polygon,
  type Zones,
} from '../composables/geometry.ts';

type Problem = ReturnType<typeof polygonError>;
interface Drag {
  id: number;
  points: Polygon;
  index: number;
  start: Point;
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
  const redraw = byId('redraw');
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
      <g fill="white" stroke="#181818" stroke-width="1.25" cursor="grab"></g>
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
      button.disabled = !!draft;
    }
    redraw.hidden = !!draft;
    tools.hidden = !draft;
    undo.disabled = !draft?.length;
    const problem = error ?? polygonError(points);
    finish.disabled = !!problem || !!drag;
    svg.style.cursor = drag ? 'grabbing' : draft ? 'crosshair' : 'default';
    const action = points.length === MAX_POINTS ? 'Valide le tracé.' : 'Ajoute un point ou valide.';
    const message = problem && messages[problem];
    hint.textContent = draft
      ? `${points.length} / ${MAX_POINTS} · ${message ?? action}`
      : (message ?? 'Déplace les points pour ajuster la zone.');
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

  function commit(points: Polygon) {
    zones = { ...zones, [active]: points };
    cancel();
    onChange(zones);
  }

  for (const name of zoneNames) {
    buttons[name].addEventListener('click', () => {
      active = name;
      cancel();
    });
  }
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
    if (draft && !polygonError(draft)) commit(draft);
  });

  svg.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    const { left, top, width, height } = svg.getBoundingClientRect();
    const x = event.clientX - left;
    const y = event.clientY - top;
    const points = (draft ?? zones[active]).slice();
    // Hit the nearest handle even if a neighbour's 44px touch target overlaps.
    let index = -1;
    let radius = event.pointerType === 'touch' ? 22 : 10;
    points.forEach(([u, v], i) => {
      const distance = Math.hypot(u * width - x, v * height - y);
      if (distance <= radius) {
        radius = distance;
        index = i;
      }
    });
    if (index < 0) {
      if (!draft || points.length === MAX_POINTS) return;
      index = points.length;
      points.push([clamp(x / width), clamp(y / height)]);
    }
    svg.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, points, index, start: points[index], x: event.clientX, y: event.clientY };
    render();
  });

  function move(event: PointerEvent, drag: Drag) {
    const { width, height } = svg.getBoundingClientRect();
    const [x, y] = drag.start;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.points[drag.index] = [
      dx && width ? clamp(x + dx / width) : x,
      dy && height ? clamp(y + dy / height) : y,
    ];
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
    else if (!error && !samePoints(points, zones[active])) return commit(points);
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
