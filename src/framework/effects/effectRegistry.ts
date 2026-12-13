export interface EffectController {
  start(): void;
  stop(): void;
  isRunning(): boolean;
}

export class EffectRegistry {
  private readonly effects = new Map<string, EffectController>();
  private activeEffectId: string | null = null;

  registerEffect(id: string, effect: EffectController): void {
    const previous = this.effects.get(id);
    if (previous === effect) return;
    if (previous) this.stop(id);
    this.effects.set(id, effect);
  }

  start(id: string): void {
    const next = this.effects.get(id);
    if (!next) {
      return;
    }

    if (this.activeEffectId !== null && this.activeEffectId !== id) this.stop();
    this.activeEffectId = null;
    next.start();
    this.activeEffectId = id;
  }

  stop(id?: string): void {
    const targetId = id ?? this.activeEffectId;
    if (targetId === null) return;
    if (this.activeEffectId === targetId) this.activeEffectId = null;
    try {
      this.effects.get(targetId)?.stop();
    } catch (error) {
      console.warn('[effectRegistry] stop failed', targetId, error);
    }
  }

  stopAll(): void {
    for (const id of [...this.effects.keys()]) this.stop(id);
    this.activeEffectId = null;
  }

  getActiveEffect(): EffectController | null {
    if (this.activeEffectId === null) {
      return null;
    }
    return this.effects.get(this.activeEffectId) ?? null;
  }

  listEffects(): string[] {
    return [...this.effects.keys()];
  }
}

interface SakuraHost {
  startSakura?: () => void;
  stopSakura?: () => void;
  isSakuraRunning?: () => boolean;
}

function getSakuraHost(): SakuraHost | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  return window as Window & SakuraHost;
}

const NONE_EFFECT: EffectController = {
  start() {},
  stop() {},
  isRunning() {
    return false;
  },
};

/**
 * Wraps /js/flower.js. The script may load after the effect is requested, so we
 * keep the desired state as `intent` and retry briefly until the host appears.
 */
function createSakuraEffect(): EffectController {
  let intent = false;
  let retriesLeft = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const clearRetry = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const scheduleRetry = () => {
    if (!intent || retryTimer !== null || retriesLeft <= 0) {
      return;
    }
    retriesLeft -= 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      apply();
    }, 100);
  };

  const apply = () => {
    const host = getSakuraHost();

    if (intent) {
      if (!host?.startSakura) {
        scheduleRetry();
        return;
      }
      if (!host.isSakuraRunning?.()) {
        host.startSakura();
      }
      return;
    }

    if (!host?.stopSakura) {
      return;
    }
    if (host.isSakuraRunning?.()) {
      host.stopSakura();
    }
  };

  return {
    start() {
      intent = true;
      retriesLeft = 50;
      clearRetry();
      apply();
    },
    stop() {
      intent = false;
      retriesLeft = 0;
      clearRetry();
      apply();
    },
    isRunning() {
      if (!intent) {
        return false;
      }
      return getSakuraHost()?.isSakuraRunning?.() ?? false;
    },
  };
}

export function createDefaultEffectRegistry(): EffectRegistry {
  const registry = new EffectRegistry();
  registry.registerEffect('none', NONE_EFFECT);
  registry.registerEffect('sakura', createSakuraEffect());
  return registry;
}
