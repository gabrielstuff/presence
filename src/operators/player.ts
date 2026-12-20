import { byId } from '../presenters/dom.ts';

interface PlayerEvents {
  loadDemo: (signal: AbortSignal) => Promise<Blob>;
  onLoad: () => void;
  onNotice: (message: string | null) => void;
}

const stamp = (seconds: number) => {
  if (!Number.isFinite(seconds)) return '00:00';
  const pad = (number: number) => String(Math.floor(number)).padStart(2, '0');
  return pad(seconds / 60) + ':' + pad(seconds % 60);
};

export function createPlayer(movie: HTMLVideoElement, { loadDemo, onLoad, onNotice }: PlayerEvents) {
  const authorize = byId('authorize');
  const seek = byId('seek', HTMLInputElement);
  const placeholder = byId('placeholder');
  let fileUrl: string | undefined;
  let download: AbortController | undefined;
  let pending: Promise<void> | null = null;
  let wanted = false;
  let blocked = false;

  function sync(shouldPlay: boolean) {
    wanted = shouldPlay;
    const hideRetry = !wanted || !blocked;
    if (authorize.hidden !== hideRetry) authorize.hidden = hideRetry;
    if (!wanted || movie.error || !fileUrl) {
      pending = null;
      if (!movie.paused) movie.pause();
      return;
    }
    if (pending || blocked || !movie.paused || movie.ended) return;
    const attempt = movie.play();
    pending = attempt;
    attempt
      .catch((error: unknown) => {
        if (attempt !== pending || (error instanceof Error && error.name === 'AbortError')) return;
        blocked = true;
        authorize.hidden = false;
        onNotice('Lecture bloquée. Autorisez la lecture ou désactivez le son.');
      })
      .finally(() => {
        if (pending === attempt) pending = null;
      });
  }

  function retry() {
    if (blocked) onNotice(null);
    blocked = false;
    sync(wanted);
  }

  async function load(selected?: File) {
    sync(false);
    onNotice(null);
    blocked = false;
    download?.abort();
    if (fileUrl) {
      URL.revokeObjectURL(fileUrl);
      fileUrl = undefined;
      movie.removeAttribute('src');
      movie.load();
    }
    movie.toggleAttribute('data-demo', !selected);
    byId('filename').textContent = selected?.name ?? 'Dérive';
    byId('edition').textContent = selected ? 'Film local' : 'Film d’essai';
    placeholder.hidden = false;
    // Ask while the file is selected, even if Safari defers video events.
    onLoad();
    let source: Blob | undefined = selected;
    if (!source) {
      download = new AbortController();
      const { signal } = download;
      try {
        source = await loadDemo(signal);
        if (signal.aborted) return;
      } catch {
        if (signal.aborted) return;
        placeholder.hidden = true;
        onNotice('Film d’essai indisponible. Recharge la page ou choisis une vidéo.');
        return;
      }
    }
    fileUrl = URL.createObjectURL(source);
    movie.src = fileUrl;
  }

  movie.onloadeddata = () => {
    placeholder.hidden = true;
  };
  movie.onerror = () => {
    sync(false);
    placeholder.hidden = true;
    onNotice('Format illisible. Essayez un MP4 H.264 avec audio AAC.');
  };
  authorize.onclick = retry;
  seek.oninput = () => {
    if (Number.isFinite(movie.duration)) movie.currentTime = (movie.duration * seek.valueAsNumber) / 100;
  };

  function updateTimeline() {
    const badge = byId('badge');
    badge.textContent = movie.ended ? 'Fin du film' : movie.paused ? 'En pause' : 'En lecture';
    badge.classList.toggle('playing', !movie.paused);
    byId('time').textContent = stamp(movie.currentTime);
    byId('duration').textContent = stamp(movie.duration);
    const pct = movie.duration > 0 ? (movie.currentTime / movie.duration) * 100 : 0;
    if (!seek.matches(':active')) seek.value = String(pct);
    seek.style.setProperty('--pos', seek.value + '%');
  }

  return {
    load,
    retry,
    sync,
    updateTimeline,
    get blocked() {
      return blocked;
    },
  };
}
