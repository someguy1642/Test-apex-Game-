const STORAGE_KEY = 'apex_overdrive_multiplayer_url';

export const DEFAULT_PRODUCTION_MULTIPLAYER_URL = 'https://test-apex-game-2.onrender.com';

export function normalizeMultiplayerUrl(raw: string | null | undefined): string {
  if (!raw) return '';
  let cleaned = raw.trim().replace(/^["']+|["']+$/g, '').trim();
  if (!cleaned) return '';

  if (/^wss:\/\//i.test(cleaned)) {
    cleaned = 'https://' + cleaned.slice(6);
  } else if (/^ws:\/\//i.test(cleaned)) {
    cleaned = 'http://' + cleaned.slice(5);
  } else if (!/^https?:\/\//i.test(cleaned)) {
    const isLocal = /^(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(cleaned);
    cleaned = `${isLocal ? 'http' : 'https'}://${cleaned}`;
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export function getEnvMultiplayerUrl(): string {
  return normalizeMultiplayerUrl(import.meta.env.VITE_MULTIPLAYER_URL as string | undefined);
}

export function getStoredMultiplayerUrl(): string {
  try {
    return normalizeMultiplayerUrl(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return '';
  }
}

export function saveStoredMultiplayerUrl(raw: string): string {
  const normalized = normalizeMultiplayerUrl(raw);
  try {
    if (normalized) {
      window.localStorage.setItem(STORAGE_KEY, normalized);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function resolveInitialMultiplayerUrl(): { url: string; isCustomOverride: boolean } {
  try {
    const params = new URLSearchParams(window.location.search);
    const serverParam = params.get('server');
    if (serverParam !== null) {
      if (serverParam.trim().toLowerCase() === 'clear') {
        saveStoredMultiplayerUrl('');
      } else {
        const normalized = saveStoredMultiplayerUrl(serverParam);
        if (normalized) {
          return { url: normalized, isCustomOverride: true };
        }
      }
    }
  } catch {
    // ignore URL errors
  }

  const stored = getStoredMultiplayerUrl();
  if (stored) {
    return { url: stored, isCustomOverride: true };
  }

  return { url: getEnvMultiplayerUrl(), isCustomOverride: false };
}
