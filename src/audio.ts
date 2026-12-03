import { MANIFEST, type LoadedAssets } from './assets';

export const MUSIC_NAME = 'music-loop';
export const MUSIC_VOLUME = 0.4;

export interface AudioGraphLike {
  createBufferSource(): {
    buffer: unknown;
    loop: boolean;
    connect(dest: unknown): unknown;
    start(when?: number): void;
  };
  createGain(): { gain: { value: number }; connect(dest: unknown): unknown };
  decodeAudioData(data: ArrayBuffer): Promise<unknown>;
  resume?(): Promise<void>;
  readonly destination: unknown;
}

export interface AudioOptions {
  /** Where the first-gesture listeners go. Defaults to `window`. */
  target?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  /** Builds the AudioContext. Defaults to `new AudioContext()`. */
  createContext?: () => AudioGraphLike;
}

export interface GameAudio {
  /** Plays a sound once by name (no extension). Does nothing for a missing or undecoded sound. */
  play(name: string): void;
}

/** Sound bytes keyed by name without extension, e.g. `sfx-click`, `music-loop`. */
export function soundBytes(assets: LoadedAssets): Record<string, ArrayBuffer> {
  const out: Record<string, ArrayBuffer> = {};
  for (const entry of MANIFEST) {
    if (entry.kind !== 'sound') continue;
    const v = assets.get(entry.name);
    if (v instanceof ArrayBuffer) out[entry.name.replace(/\.[^.]+$/, '')] = v;
  }
  return out;
}

/**
 * Web Audio wrapper. Nothing is created until the first pointer or key event (Req 15.3).
 * Then every sound is decoded; failures are skipped silently.
 */
export function createAudio(
  sounds: Record<string, ArrayBuffer>,
  options: AudioOptions = {},
): GameAudio {
  const target = options.target ?? (typeof window !== 'undefined' ? window : undefined);
  const createContext =
    options.createContext ??
    ((): AudioGraphLike => new AudioContext() as unknown as AudioGraphLike);

  let ctx: AudioGraphLike | null = null;
  const decoded = new Map<string, unknown>();
  let musicStarted = false;

  const startMusic = (): void => {
    const buffer = decoded.get(MUSIC_NAME);
    if (!ctx || !buffer || musicStarted) return;
    musicStarted = true;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffer;
    src.loop = true;
    gain.gain.value = MUSIC_VOLUME;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  };

  const unlock = (): void => {
    target?.removeEventListener('pointerdown', unlock);
    target?.removeEventListener('keydown', unlock);
    try {
      ctx = createContext();
      void ctx.resume?.().catch(() => {});
    } catch {
      ctx = null;
      return;
    }
    const c = ctx;
    void Promise.all(
      Object.entries(sounds).map(async ([name, bytes]) => {
        try {
          decoded.set(name, await c.decodeAudioData(bytes.slice(0)));
        } catch {
          // Undecodable sound: play() stays silent for it.
        }
      }),
    ).then(startMusic);
  };

  target?.addEventListener('pointerdown', unlock);
  target?.addEventListener('keydown', unlock);

  return {
    play(name: string): void {
      const buffer = decoded.get(name);
      if (!ctx || !buffer) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.start();
      } catch {
        // Never let sound break the game.
      }
    },
  };
}
