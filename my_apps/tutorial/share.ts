import './guide.css';

const prefix = '#design=';
const maxCompressed = 24_000;
const maxDecoded = 160_000;

async function readLimited(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new Error('This design is too large for a link. Try Save design instead.');
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  const bytes = new Uint8Array(size);
  let start = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, start);
    start += chunk.byteLength;
  }
  return bytes;
}

export async function encodeDesignLink(snapshot: unknown): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(snapshot));
  if (json.length > maxDecoded) throw new Error('This design is too large for a link. Try Save design instead.');
  const data = await readLimited(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip')), maxCompressed);
  return prefix + btoa(String.fromCharCode(...data)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function decodeDesignLink(hash: string): Promise<unknown> {
  if (!hash.startsWith(prefix)) return null;
  const token = hash.slice(prefix.length);
  if (token.length > Math.ceil(maxCompressed * 4 / 3) || !/^[\w-]+$/.test(token)) throw new Error('Invalid design link.');
  const bytes = Uint8Array.from(atob(token.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
  const json = await readLimited(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')), maxDecoded);
  return JSON.parse(new TextDecoder().decode(json));
}

export async function shareDesign(snapshot: unknown, report: (message: string) => void): Promise<void> {
  try {
    const url = new URL(location.href);
    url.search = '';
    url.hash = await encodeDesignLink(snapshot);
    const dialog = document.createElement('dialog');
    dialog.className = 'craft-share';
    dialog.setAttribute('aria-label', 'Share design');
    const title = document.createElement('h2');
    title.textContent = 'Share design';
    const field = document.createElement('input');
    field.readOnly = true;
    field.setAttribute('aria-label', 'Design link');
    field.value = url.href;
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Copy link';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(url.href);
        copy.textContent = 'Copied';
      } catch {
        field.focus();
        field.select();
      }
    });
    const open = document.createElement('a');
    open.href = url.href;
    open.target = '_blank';
    open.rel = 'noopener';
    open.textContent = 'Open shared design';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove());
    const actions = document.createElement('div');
    actions.className = 'craft-guide-actions';
    actions.append(copy, open, close);
    dialog.append(title, field, actions);
    document.body.append(dialog);
    dialog.showModal();
  } catch (error) {
    report(error instanceof Error ? error.message : 'Could not share this design.');
  }
}

export function bindSharedDesign(apply: (snapshot: Record<string, unknown>) => void, report: (message: string) => void): void {
  const open = async () => {
    const hash = location.hash;
    if (!hash.startsWith(prefix)) return;
    try {
      const snapshot = await decodeDesignLink(hash);
      if (hash !== location.hash) return;
      if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) throw new Error('Invalid design link.');
      apply(snapshot as Record<string, unknown>);
      report('Shared design opened.');
    } catch {
      report('Could not open this design link.');
    }
  };
  addEventListener('hashchange', () => void open());
  void open();
}
