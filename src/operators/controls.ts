import { byId as $ } from '../presenters/dom.ts';

export function bindControls(film: HTMLCanvasElement) {
  const siteUrl = location.origin + location.pathname;
  const screen = $('screen');
  const shareUrl = $('shareUrl', HTMLInputElement);
  $('openDirect', HTMLAnchorElement).href = siteUrl;
  $('closeShare').onclick = () => {
    $('shareFallback').hidden = true;
  };
  $('share').onclick = async () => {
    try {
      if (navigator.share) return await navigator.share({ title: document.title, url: siteUrl });
      await navigator.clipboard.writeText(siteUrl);
      const button = $('share');
      button.classList.add('copied');
      setTimeout(() => button.classList.remove('copied'), 1800);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      $('shareFallback').hidden = false;
      shareUrl.value = siteUrl;
      shareUrl.select();
    }
  };
  $('fullscreen').onclick = async () => {
    if (screen.requestFullscreen) {
      try {
        await screen.requestFullscreen();
        return;
      } catch {
        /* iPhone uses the inline view. */
      }
    }
    screen.classList.add('theater');
  };
  film.onclick = () => {
    if (screen.classList.contains('theater')) screen.classList.remove('theater');
  };
  $('exit').onclick = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    screen.classList.remove('theater');
  };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') screen.classList.remove('theater');
  });
}
