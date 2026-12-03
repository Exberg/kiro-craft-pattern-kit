import { describe, expect, it } from 'vitest';
import { createAudio, type AudioGraphLike } from '../src/audio';

function fakeTarget() {
  const handlers = new Map<string, () => void>();
  return {
    addEventListener: (t: string, h: unknown) => void handlers.set(t, h as () => void),
    removeEventListener: (t: string) => void handlers.delete(t),
    fire: (t: string) => handlers.get(t)?.(),
    count: () => handlers.size,
  };
}

function fakeCtx(failOn: string[] = []) {
  const log = { created: 0, starts: 0, loops: [] as boolean[], volumes: [] as number[] };
  const ctx: AudioGraphLike = {
    destination: {},
    createBufferSource: () => {
      const s = {
        buffer: null as unknown,
        loop: false,
        connect: () => undefined,
        start: () => {
          log.starts++;
          log.loops.push(s.loop);
        },
      };
      return s;
    },
    createGain: () => {
      const g = { gain: { value: 1 }, connect: () => undefined };
      log.volumes.push(0);
      Object.defineProperty(g.gain, 'value', {
        set: (v: number) => void (log.volumes[log.volumes.length - 1] = v),
        get: () => log.volumes[log.volumes.length - 1],
      });
      return g;
    },
    decodeAudioData: async (b) => {
      if (failOn.includes(String(new Uint8Array(b)[0]))) throw new Error('bad');
      return { decoded: true };
    },
  };
  return { ctx, log, factory: () => { log.created++; return ctx; } };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const bytes = (n: number) => new Uint8Array([n]).buffer;

describe('audio', () => {
  it('creates no context before a gesture, and play is silent', () => {
    const t = fakeTarget();
    const f = fakeCtx();
    const a = createAudio({ 'sfx-click': bytes(1) }, { target: t, createContext: f.factory });
    a.play('sfx-click');
    expect(f.log.created).toBe(0);
    expect(f.log.starts).toBe(0);
  });

  it('unlocks once, decodes, plays known sounds, ignores unknown or undecodable', async () => {
    const t = fakeTarget();
    const f = fakeCtx(['2']);
    const a = createAudio(
      { 'sfx-click': bytes(1), 'sfx-cut': bytes(2) },
      { target: t, createContext: f.factory },
    );
    t.fire('pointerdown');
    await flush();
    expect(f.log.created).toBe(1);
    expect(t.count()).toBe(0);
    a.play('sfx-click');
    expect(f.log.starts).toBe(1);
    a.play('sfx-cut');
    a.play('nope');
    expect(f.log.starts).toBe(1);
  });

  it('starts music-loop on first gesture, looping at 40% volume', async () => {
    const t = fakeTarget();
    const f = fakeCtx();
    createAudio({ 'music-loop': bytes(3) }, { target: t, createContext: f.factory });
    t.fire('keydown');
    await flush();
    expect(f.log.loops).toEqual([true]);
    expect(f.log.volumes).toEqual([0.4]);
  });

  it('survives a failing AudioContext constructor', () => {
    const t = fakeTarget();
    const a = createAudio({}, { target: t, createContext: () => { throw new Error('no audio'); } });
    expect(() => { t.fire('pointerdown'); a.play('x'); }).not.toThrow();
  });
});
