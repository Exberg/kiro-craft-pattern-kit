import { mkdir, readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import type { Connect, Plugin } from 'vite';
import { createLeaderboardHandler } from './leaderboard';
import { createLeaderboardStore } from './leaderboard-store';

/** An opt-in Postgres database for local play and review. Vercel uses the Neon adapter instead. */
export function localLeaderboard(): Plugin {
  function mount(middlewares: Connect.Server) {
    let handler: Promise<ReturnType<typeof createLeaderboardHandler>> | undefined;
    middlewares.use('/api/leaderboard', async (req, res) => {
      try {
        handler ??= import('@electric-sql/pglite').then(async ({ PGlite }) => {
          const directory = process.env.PAPER_GHOST_LOCAL_DB ?? '.leaderboard-local/preview';
          await mkdir(directory, { recursive: true });
          const db = await PGlite.create(directory);
          await db.exec(await readFile('db/leaderboard.sql', 'utf8'));
          return createLeaderboardHandler(createLeaderboardStore(async (statement, params) => (await db.query(statement, params)).rows));
        }).catch((error) => {
          handler = undefined;
          throw error;
        });
        const headers = new Headers();
        for (const [name, value] of Object.entries(req.headers)) {
          if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
        }
        const method = req.method ?? 'GET';
        const request = new Request(`http://localhost/api/leaderboard${req.url === '/' ? '' : req.url ?? ''}`, {
          method,
          headers,
          ...(method !== 'GET' && method !== 'HEAD' ? {
            body: Readable.toWeb(req) as unknown as ReadableStream<Uint8Array>,
            duplex: 'half',
          } : {}),
        });
        const response = await (await handler)(request);
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(await response.text());
      } catch (error) {
        console.error('Local leaderboard failed', error);
        res.writeHead(503, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'Could not open the local leaderboard database.' }));
      }
    });
  }

  return {
    name: 'paper-ghost-local-leaderboard',
    configureServer(server) { mount(server.middlewares); },
    configurePreviewServer(server) { mount(server.middlewares); },
  };
}
