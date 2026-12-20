import { parseConfig, storageKey, type Config } from './config.ts';

type SettingsStore = Pick<Storage, 'getItem' | 'setItem'>;

// A session may only replace a readable configuration that it actually loaded.
export function openSettings(fallback: Config, getStore: () => SettingsStore = () => localStorage) {
  let snapshot: string | null;
  let config: Config;
  try {
    snapshot = getStore().getItem(storageKey);
    config = snapshot === null ? fallback : parseConfig(snapshot);
  } catch {
    const warning = 'Réglages locaux préservés. Exporte tes modifications en JSON.';
    return { config: fallback, warning, save: () => warning };
  }

  function save(next: Config): string | null {
    try {
      const store = getStore();
      if (store.getItem(storageKey) !== snapshot) {
        return 'Réglages modifiés ailleurs. Exporte en JSON avant de recharger.';
      }
      const text = JSON.stringify(next);
      parseConfig(text);
      store.setItem(storageKey, text);
      snapshot = text;
      return null;
    } catch {
      return 'Sauvegarde locale indisponible. Exporte tes réglages en JSON.';
    }
  }

  return { config, warning: null, save };
}
