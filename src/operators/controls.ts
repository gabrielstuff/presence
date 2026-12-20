import { byId as $ } from '../presenters/dom.ts';

const settingsPath = '/reglages';

interface SettingsActions {
  save: () => boolean;
  cancel: () => void;
}

export function bindControls(film: HTMLCanvasElement, { save, cancel }: SettingsActions) {
  const panel = $('debug');
  const screen = $('screen');
  let typed = 0;

  function syncView() {
    const open = location.pathname === settingsPath;
    typed = 0;
    panel.hidden = !open;
    if (open) {
      panel.scrollTop = 0;
      panel.focus({ preventScroll: true });
    } else {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && panel.contains(focused)) focused.blur();
      cancel();
      $('shareFallback').hidden = true;
    }
  }

  // Keep the camera stream, object URLs and playback position alive across views.
  function navigate(open: boolean) {
    history.pushState(null, '', open ? settingsPath : '/');
    syncView();
  }
  if (location.pathname === settingsPath + '/' || location.pathname === settingsPath + '.html')
    history.replaceState(null, '', settingsPath);
  window.addEventListener('popstate', syncView);
  syncView();
  $('closeDebug').onclick = () => navigate(false);
  $('save').onclick = () => {
    if (save()) navigate(false);
    else $('saved').scrollIntoView({ block: 'center' });
  };
  document.addEventListener('keydown', event => {
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;
    if (event.key === 'Escape' && !panel.hidden) {
      navigate(false);
      return;
    }
    const target = event.target;
    if (
      !panel.hidden &&
      target instanceof HTMLElement &&
      (target.isContentEditable || target.closest('input, textarea, select'))
    )
      return;
    const key = event.key.toLowerCase();
    if (key === 'x') {
      event.preventDefault();
      navigate(!!panel.hidden);
    } else if (panel.hidden && key.length === 1) {
      if (key === '/') event.preventDefault();
      typed = key === '/' ? 1 : key === settingsPath[typed] ? typed + 1 : 0;
      if (typed === settingsPath.length) navigate(true);
    }
  });

  async function project() {
    if (!panel.hidden) navigate(false);
    if (!screen.requestFullscreen || document.fullscreenElement) return;
    try {
      await screen.requestFullscreen();
    } catch {
      // The film already fills the viewport when native fullscreen is unavailable.
    }
  }
  film.onclick = project;
  $('fullscreen').onclick = project;
  bindSharing();
}

function bindSharing() {
  const siteUrl = location.origin + '/';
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
}
