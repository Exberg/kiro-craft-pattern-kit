import { describe, expect, it } from 'vitest';
import {
  END_SCALE_VH,
  FADE_MS,
  FLASH_MS,
  GROW_MS,
  HOLD_MS,
  START_SCALE_VH,
  SUMMON_TOTAL_MS,
  TIMEOUT_TOTAL_MS,
  jumpscareFrame,
} from '../src/screens/jumpscare';

describe('jumpscare timing', () => {
  it('summon total is 1.5 s and under 2000 ms (Req 3.2)', () => {
    expect(SUMMON_TOTAL_MS).toBe(FLASH_MS + GROW_MS + HOLD_MS + FADE_MS);
    expect(SUMMON_TOTAL_MS).toBeLessThan(2000);
    expect(TIMEOUT_TOTAL_MS).toBeLessThan(2000);
  });

  it('scales 0.4 to 1.3 viewport heights', () => {
    expect(START_SCALE_VH).toBe(0.4);
    expect(END_SCALE_VH).toBe(1.3);
  });

  it('summon: flash, then growth, hold, fade', () => {
    expect(jumpscareFrame(0, false)).toMatchObject({ flash: true, ghost: false });
    expect(jumpscareFrame(FLASH_MS, false)).toMatchObject({ flash: false, ghost: true, grow: 0 });
    expect(jumpscareFrame(FLASH_MS + GROW_MS + 1, false).grow).toBe(1);
    expect(jumpscareFrame(FLASH_MS + GROW_MS + HOLD_MS + FADE_MS / 2, false).opacity).toBeCloseTo(0.5);
  });

  it('timeout has no flash and starts growing at once', () => {
    expect(jumpscareFrame(0, true)).toMatchObject({ flash: false, ghost: true, grow: 0 });
  });
});
