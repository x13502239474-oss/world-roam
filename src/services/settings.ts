import type { UserSettings } from '../types/place';

const SETTINGS_STORAGE_KEY = 'world-roam-settings-v1';

export const DEFAULT_SETTINGS: UserSettings = {
  runtimeApiKey: '',
  defaultFov: 90,
  defaultPitch: 0,
  enableOnlineGeocoding: true,
  mapTheme: 'slate',
};

export function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      runtimeApiKey: typeof parsed.runtimeApiKey === 'string' ? parsed.runtimeApiKey.trim() : '',
      defaultFov:
        typeof parsed.defaultFov === 'number' && parsed.defaultFov >= 20 && parsed.defaultFov <= 100
          ? parsed.defaultFov
          : DEFAULT_SETTINGS.defaultFov,
      defaultPitch:
        typeof parsed.defaultPitch === 'number' && parsed.defaultPitch >= -45 && parsed.defaultPitch <= 45
          ? parsed.defaultPitch
          : DEFAULT_SETTINGS.defaultPitch,
      enableOnlineGeocoding:
        typeof parsed.enableOnlineGeocoding === 'boolean'
          ? parsed.enableOnlineGeocoding
          : DEFAULT_SETTINGS.enableOnlineGeocoding,
      mapTheme: parsed.mapTheme === 'standard' || parsed.mapTheme === 'slate' ? parsed.mapTheme : 'slate',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(next: UserSettings): UserSettings {
  const sanitized: UserSettings = {
    ...next,
    runtimeApiKey: next.runtimeApiKey.trim(),
  };
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(sanitized));
  return sanitized;
}

export function resolveApiKey(settings: UserSettings): {
  key: string;
  source: 'env' | 'local' | 'none';
} {
  const envKey = (import.meta.env.VITE_GOOGLE_MAPS_EMBED_API_KEY || '').trim();
  if (envKey) {
    return { key: envKey, source: 'env' };
  }
  const localKey = settings.runtimeApiKey.trim();
  if (localKey) {
    return { key: localKey, source: 'local' };
  }
  return { key: '', source: 'none' };
}
