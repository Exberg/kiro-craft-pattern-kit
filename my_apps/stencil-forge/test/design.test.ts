import { createLog, parse } from '@paper-cut-kit/core';
import { describe, expect, it } from 'vitest';
import { readPumpkinDesign, serializePumpkinDesign } from '../src/design';
import { PUMPKIN_SURFACE } from '../src/mask';

describe('pumpkin designs', () => {
  const log = createLog(PUMPKIN_SURFACE, 'pumpkin');

  it('preserves the lantern view in a file a core pattern reader can also open', () => {
    const design = { log, lights: [{ x: 80, y: 120, color: '#3d8bff' }], rotation: Math.PI, night: true };
    const json = serializePumpkinDesign(design);
    expect(readPumpkinDesign(JSON.parse(json))).toEqual(design);
    expect(readPumpkinDesign(design)).toEqual(design);
    expect(parse(json)).toEqual({ ok: true, value: log });
  });

  it('opens an old operation log with the original unlit front view', () => {
    expect(readPumpkinDesign(log)).toEqual({ log, lights: [], rotation: 0, night: false });
  });
});
