import { cameraAllowed } from '../composables/camera-policy.ts';
import { byId } from '../presenters/dom.ts';

const button = byId('test', HTMLButtonElement);
const stop = byId('stop');
const status = byId('status');
const details = byId('details');
const video = byId('preview', HTMLVideoElement);
const copy = byId('copy');
let stream: MediaStream | undefined;
let timer: number | undefined;
let run = 0;
const lines = [
  'Test caméra',
  navigator.userAgent,
  'HTTPS · ' + window.isSecureContext,
  'Fenêtre · ' + (window === window.top ? 'directe' : 'intégrée'),
  'API caméra · ' + (typeof navigator.mediaDevices?.getUserMedia === 'function'),
  'Politique caméra · ' + (cameraAllowed() ?? 'non exposée'),
];

function state(text: string) {
  status.textContent = text;
  lines.push(text);
  details.textContent = lines.join('\n');
}

function cleanup() {
  run++;
  window.clearTimeout(timer);
  stream?.getTracks().forEach(track => track.stop());
  stream = undefined;
  video.srcObject = null;
  button.disabled = false;
  stop.hidden = true;
}

button.onclick = async () => {
  cleanup();
  const current = run;
  button.disabled = true;
  stop.hidden = false;
  state('C1 — Bouton reçu. Demande de caméra envoyée…');
  let stage = 'C0';
  try {
    if (!window.isSecureContext) throw new Error('Cette page doit être ouverte en HTTPS.');
    if (typeof navigator.mediaDevices?.getUserMedia !== 'function')
      throw new Error('API caméra indisponible dans cette fenêtre.');
    // Request camera access directly in the tap handler, before the first await.
    const request = navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user' } });
    stage = 'C4';
    timer = window.setTimeout(() => {
      if (current === run) state('C2 — Le navigateur ne répond pas encore à la demande de caméra.');
    }, 10000);
    const value = await request;
    if (current !== run) {
      value.getTracks().forEach(track => track.stop());
      return;
    }
    window.clearTimeout(timer);
    stream = value;
    stage = 'V1';
    state('C3 — Accès caméra accordé. Ouverture de l’image…');
    video.srcObject = stream;
    video.muted = true;
    timer = window.setTimeout(() => {
      if (current === run) state('V2 — Caméra autorisée, mais aucune image reçue.');
    }, 10000);
    await video.play();
    if (current !== run) return;
    window.clearTimeout(timer);
    state('OK — La caméra fonctionne.');
  } catch (error) {
    if (current !== run) return;
    const message = error instanceof Error ? error.name + ' · ' + error.message : String(error);
    state(stage + ' — ' + message);
    cleanup();
  }
};
stop.onclick = () => {
  cleanup();
  state('STOP — Caméra arrêtée.');
};
window.addEventListener('pagehide', cleanup);
copy.onclick = async () => {
  const text = lines.join('\n');
  try {
    await navigator.clipboard.writeText(text);
    copy.textContent = 'Diagnostic copié';
  } catch {
    const field = byId('report', HTMLTextAreaElement);
    field.hidden = false;
    field.value = text;
    field.focus();
    field.select();
  }
};
state('PRÊT — Appuyez sur Activer la caméra.');
