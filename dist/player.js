const stamp = seconds => {
  if (!Number.isFinite(seconds)) return '00:00';
  const pad = number => String(Math.floor(number)).padStart(2, '0');
  return pad(seconds / 60) + ':' + pad(seconds % 60);
};

export function createPlayer(movie, { onLoad, onNotice }) {
  const authorize = document.getElementById('authorize');
  const seek = document.getElementById('seek');
  const loop = document.getElementById('loop');
  const sound = document.getElementById('sound');
  const file = document.getElementById('file');
  const placeholder = document.getElementById('placeholder');
  let fileUrl;
  let pending;
  let wanted = false;
  let blocked = false;

  function sync(shouldPlay) {
    wanted = shouldPlay;
    const hideRetry = !wanted || !blocked;
    if (authorize.hidden !== hideRetry) authorize.hidden = hideRetry;
    if (!wanted || movie.error) {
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

  function load(selected) {
    sync(false);
    onNotice(null);
    blocked = false;
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl = selected && URL.createObjectURL(selected);
    document.getElementById('filename').textContent = selected?.name ?? 'Vidéo de test';
    placeholder.hidden = false;
    // Register once per source. Repeated media events must not restart a
    // stopped camera. Do not wait for decoded frames on mobile.
    movie.addEventListener('loadstart', onLoad, { once: true });
    movie.src = fileUrl ?? './demo.mp4';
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
  sound.onchange = () => {
    movie.muted = !sound.checked;
    retry();
  };
  movie.loop = loop.checked;
  loop.onchange = () => {
    movie.loop = loop.checked;
  };
  document.getElementById('choose').onclick = () => file.click();
  file.onchange = () => {
    if (file.files[0]) load(file.files[0]);
    file.value = '';
  };
  seek.oninput = () => {
    if (Number.isFinite(movie.duration)) movie.currentTime = (movie.duration * seek.valueAsNumber) / 100;
  };

  function updateTimeline() {
    document.getElementById('badge').textContent = movie.paused ? 'EN PAUSE' : 'EN LECTURE';
    document.getElementById('time').textContent = stamp(movie.currentTime) + ' / ' + stamp(movie.duration);
    if (movie.duration > 0 && document.activeElement !== seek) {
      seek.value = (movie.currentTime / movie.duration) * 100;
    }
  }

  return {
    load,
    sync,
    updateTimeline,
    get blocked() {
      return blocked;
    },
  };
}
