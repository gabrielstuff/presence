const stamp = seconds => {
  if (!Number.isFinite(seconds)) return '00:00';
  const pad = number => String(Math.floor(number)).padStart(2, '0');
  return pad(seconds / 60) + ':' + pad(seconds % 60);
};

export function createPlayer(movie, { onLoad, onNotice }) {
  const authorize = document.getElementById('authorize');
  const seek = document.getElementById('seek');
  const placeholder = document.getElementById('placeholder');
  let fileUrl;
  let download;
  let pending;
  let wanted = false;
  let blocked = false;

  function sync(shouldPlay) {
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
      .catch(error => {
        if (attempt !== pending || error.name === 'AbortError') return;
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

  async function load(selected) {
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
    document.getElementById('filename').textContent = selected?.name ?? 'Dérive';
    document.getElementById('edition').textContent = selected ? 'Film local' : 'Film d’essai';
    placeholder.hidden = false;
    // Ask while the file is selected, even if Safari defers video events.
    onLoad();
    let source = selected;
    if (!source) {
      // Workers Static Assets serves full responses. Give Safari a seekable
      // blob for this small demo, without ever buffering the artist's files.
      download = new AbortController();
      const { signal } = download;
      try {
        const response = await fetch(new URL('./demo.mp4', import.meta.url).href, { signal });
        if (!response.ok) throw Error();
        source = await response.blob();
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
    const badge = document.getElementById('badge');
    badge.textContent = movie.ended ? 'Fin du film' : movie.paused ? 'En pause' : 'En lecture';
    badge.classList.toggle('playing', !movie.paused);
    document.getElementById('time').textContent = stamp(movie.currentTime);
    document.getElementById('duration').textContent = stamp(movie.duration);
    const pct = movie.duration > 0 ? (movie.currentTime / movie.duration) * 100 : 0;
    if (!seek.matches(':active')) seek.value = pct;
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
