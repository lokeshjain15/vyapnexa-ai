import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { handlePromoGeneration } from './api/generate-promo';
import { handleStoreRequest } from './api/store';

function loadDevEnvKey(name: string): string | undefined {
  if (process.env[name]) return process.env[name];
  for (const envFile of ['.env.local', '.env']) {
    const full = resolve(process.cwd(), envFile);
    if (!existsSync(full)) continue;
    const lines = readFileSync(full, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (match && match[1] === name) {
        return match[2]!.replace(/^['"]|['"]$/g, '').trim();
      }
    }
  }
  return undefined;
}

function localPromoApiPlugin(): Plugin {
  return {
    name: 'vyapnexa-local-promo-api',
    configureServer(server) {
      server.middlewares.use('/api/generate-promo', (req, res, next) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed. Use POST.' }));
          return;
        }

        const chunks: string[] = [];
        let total = 0;
        req.setEncoding('utf8');
        req.on('data', (chunk: string) => {
          total += Buffer.byteLength(chunk, 'utf8');
          if (total <= 24 * 1024) {
            chunks.push(chunk);
          }
        });
        req.on('end', async () => {
          if (total > 24 * 1024) {
            res.statusCode = 413;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Request payload too large.' }));
            return;
          }
          try {
            const raw = chunks.join('');
            const parsed = raw ? JSON.parse(raw) : {};
            const result = await handlePromoGeneration(
              parsed,
              loadDevEnvKey('GEMINI_API_KEY'),
              loadDevEnvKey('GEMINI_MODEL') || 'gemini-3.1-flash-lite',
            );
            res.statusCode = result.status;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(result.body));
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid JSON request body.' }));
          }
        });
        req.on('error', () => next());
      });

      server.middlewares.use('/api/store', (req, res, next) => {
        const urlObj = new URL(req.url || '/', 'http://localhost');
        const storeId = urlObj.searchParams.get('storeId') ?? undefined;

        if (req.method === 'GET') {
          void handleStoreRequest({
            method: 'GET',
            storeId,
            mongoUri: loadDevEnvKey('MONGODB_URI'),
            dbName: loadDevEnvKey('MONGODB_DB') || 'vyapnexa',
          }).then((result) => {
            res.statusCode = result.status;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(result.body));
          });
          return;
        }

        if (req.method !== 'PUT') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed. Use GET or PUT.' }));
          return;
        }

        const chunks: string[] = [];
        let total = 0;
        req.setEncoding('utf8');
        req.on('data', (chunk: string) => {
          total += Buffer.byteLength(chunk, 'utf8');
          if (total <= 2 * 1024 * 1024) {
            chunks.push(chunk);
          }
        });
        req.on('end', async () => {
          if (total > 2 * 1024 * 1024) {
            res.statusCode = 413;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Request payload too large.' }));
            return;
          }
          try {
            const raw = chunks.join('');
            const parsed = raw ? JSON.parse(raw) : {};
            const result = await handleStoreRequest({
              method: 'PUT',
              body: parsed,
              mongoUri: loadDevEnvKey('MONGODB_URI'),
              dbName: loadDevEnvKey('MONGODB_DB') || 'vyapnexa',
            });
            res.statusCode = result.status;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(result.body));
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid JSON request body.' }));
          }
        });
        req.on('error', () => next());
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localPromoApiPlugin()],
});
