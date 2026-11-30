export type CrazyGamesEnvironment = 'crazygames' | 'local' | 'disabled';

interface CrazyGamesSettings {
  muteAudio?: boolean;
  disableChat?: boolean;
}

interface CrazyGamesUser {
  username?: string;
}

interface CrazyGamesSDKInstance {
  environment?: CrazyGamesEnvironment;
  init: () => Promise<void>;
  game?: {
    settings?: CrazyGamesSettings;
    loadingStart?: () => void;
    loadingStop?: () => void;
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
    addSettingsChangeListener?: (listener: (settings: CrazyGamesSettings) => void) => void;
    removeSettingsChangeListener?: (listener: (settings: CrazyGamesSettings) => void) => void;
  };
  user?: {
    isUserAccountAvailable?: boolean;
    getUser?: () => Promise<CrazyGamesUser | null>;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSDKInstance;
    };
  }
}

let sdkReady = false;
let sdkDisabled = false;
let initPromise: Promise<boolean> | null = null;
let loadingStarted = false;
let loadingStopped = false;
let desiredGameplayActive = false;
let sdkGameplayActive = false;

export function getInitialPlatformMuteFromUrl(): boolean {
  try {
    const val = new URLSearchParams(window.location.search).get('muteAudio');
    return val === 'true' || val === '1';
  } catch {
    return false;
  }
}

function getSdk(): CrazyGamesSDKInstance | null {
  if (typeof window === 'undefined') return null;
  const sdk = window.CrazyGames?.SDK;
  if (!sdk || sdk.environment === 'disabled' || sdkDisabled) return null;
  return sdk;
}

function syncGameplayState(sdk: CrazyGamesSDKInstance): void {
  if (!sdkReady || desiredGameplayActive === sdkGameplayActive) return;
  sdkGameplayActive = desiredGameplayActive;
  try {
    if (desiredGameplayActive) {
      sdk.game?.gameplayStart?.();
    } else {
      sdk.game?.gameplayStop?.();
    }
  } catch {
    // ignore when SDK disabled
  }
}

export async function initCrazyGamesSdk(
  onSettingsChange?: (settings: { muteAudio: boolean }) => void,
): Promise<{ active: boolean; muteAudio: boolean; cleanup: () => void }> {
  const urlMuted = getInitialPlatformMuteFromUrl();
  let currentMuted = urlMuted;
  let listener: ((settings: CrazyGamesSettings) => void) | null = null;

  const sdk = getSdk();
  if (!sdk) {
    return { active: false, muteAudio: currentMuted, cleanup: () => {} };
  }

  if (!initPromise) {
    initPromise = sdk
      .init()
      .then(() => {
        sdkReady = true;
        if (loadingStarted) {
          try {
            sdk.game?.loadingStart?.();
          } catch {
            // ignore
          }
        }
        if (loadingStopped) {
          try {
            sdk.game?.loadingStop?.();
          } catch {
            // ignore
          }
        }
        syncGameplayState(sdk);
        return true;
      })
      .catch(() => {
        sdkDisabled = true;
        sdkReady = false;
        return false;
      });
  }

  const active = await initPromise;
  if (!active || sdk.environment === 'disabled') {
    sdkDisabled = true;
    return { active: false, muteAudio: currentMuted, cleanup: () => {} };
  }

  currentMuted = urlMuted || Boolean(sdk.game?.settings?.muteAudio);

  if (onSettingsChange) {
    listener = (settings: CrazyGamesSettings) => {
      onSettingsChange({ muteAudio: Boolean(settings?.muteAudio) });
    };
    try {
      sdk.game?.addSettingsChangeListener?.(listener);
    } catch {
      listener = null;
    }
  }

  return {
    active: true,
    muteAudio: currentMuted,
    cleanup: () => {
      if (listener) {
        try {
          sdk.game?.removeSettingsChangeListener?.(listener);
        } catch {
          // ignore
        }
        listener = null;
      }
    },
  };
}

export function signalCrazyGamesLoadingStart(): void {
  if (loadingStarted || loadingStopped) return;
  loadingStarted = true;
  const sdk = getSdk();
  if (!sdk || !sdkReady) return;
  try {
    sdk.game?.loadingStart?.();
  } catch {
    // ignore when SDK disabled
  }
}

export function signalCrazyGamesLoadingStop(): void {
  if (loadingStopped) return;
  loadingStopped = true;
  const sdk = getSdk();
  if (!sdk || !sdkReady) return;
  try {
    sdk.game?.loadingStop?.();
  } catch {
    // ignore when SDK disabled
  }
}

export function setCrazyGamesGameplayActive(active: boolean): void {
  desiredGameplayActive = active;
  const sdk = getSdk();
  if (!sdk) return;
  syncGameplayState(sdk);
}

export async function getCrazyGamesUsername(): Promise<string | null> {
  const sdk = getSdk();
  if (!sdk || !sdkReady || !sdk.user?.isUserAccountAvailable || !sdk.user.getUser) {
    return null;
  }
  try {
    const user = await sdk.user.getUser();
    const raw = user?.username?.trim();
    if (!raw) return null;
    return raw.slice(0, 14);
  } catch {
    return null;
  }
}
