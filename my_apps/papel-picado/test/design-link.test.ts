// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { decodeDesignLink, encodeDesignLink } from '../../tutorial/share';

describe('design links', () => {
  it('round-trips geometry and presentation through a portable URL fragment', async () => {
    const scene = { log: { ops: [{ type: 'unfold' }] }, color: '#ffaaff', rotation: .25, title: 'Mi fantasma 👻' };
    const fragment = await encodeDesignLink(scene);
    expect(fragment).toMatch(/^#design=[A-Za-z0-9_-]+$/);
    expect(await decodeDesignLink(fragment)).toEqual(scene);
  });

  it('ignores other anchors and rejects malformed or oversized snapshots', async () => {
    expect(await decodeDesignLink('#stencil-forge')).toBeNull();
    await expect(decodeDesignLink('#design=*')).rejects.toThrow();
    await expect(encodeDesignLink('a'.repeat(160_001))).rejects.toThrow(/too large/);
  });
});
