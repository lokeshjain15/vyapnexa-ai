import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { handlePromoGeneration } from './api/generate-promo';
import { handleAuthRoute } from './api/auth';
import { handleBusinessRoute } from './api/business';
import { handleCommerceRoute } from './api/commerce';
import { handleInventoryRoute } from './api/inventory';
import {
  extractBearerToken,
  handleStoreCreate,
  handleStoreRequest,
} from './api/store';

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
        const authHeader = Array.isArray(req.headers.authorization)
          ? req.headers.authorization[0]
          : req.headers.authorization;
        const authToken = extractBearerToken(authHeader);
        const clientIp = req.socket?.remoteAddress ?? '127.0.0.1';
        const mongoUri = loadDevEnvKey('MONGODB_URI');
        const dbName = loadDevEnvKey('MONGODB_DB') || 'vyapnexa';

        const sendResult = (result: {
          status: number;
          headers?: Record<string, string>;
          body: Record<string, unknown>;
        }) => {
          res.statusCode = result.status;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store, max-age=0');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          if (result.headers) {
            for (const [k, v] of Object.entries(result.headers)) {
              res.setHeader(k, v);
            }
          }
          res.end(JSON.stringify(result.body));
        };

        if (req.method === 'POST') {
          void handleStoreCreate({
            mongoUri,
            dbName,
            clientIp,
          }).then(sendResult);
          return;
        }

        if (req.method === 'GET') {
          void handleStoreRequest({
            method: 'GET',
            storeId,
            authToken,
            clientIp,
            mongoUri,
            dbName,
          }).then(sendResult);
          return;
        }

        if (req.method !== 'PUT') {
          sendResult({
            status: 405,
            body: { error: 'Method not allowed. Use GET, PUT, or POST.' },
          });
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
            sendResult({ status: 413, body: { error: 'Request payload too large.' } });
            return;
          }
          try {
            const raw = chunks.join('');
            const parsed = raw ? JSON.parse(raw) : {};
            const result = await handleStoreRequest({
              method: 'PUT',
              body: parsed,
              authToken,
              clientIp,
              mongoUri,
              dbName,
            });
            sendResult(result);
          } catch {
            sendResult({ status: 400, body: { error: 'Invalid JSON request body.' } });
          }
        });
        req.on('error', () => next());
      });

      const serverEnvKeys = [
        'MONGODB_URI',
        'MONGODB_DB',
        'MONGODB_DNS_SERVERS',
        'GEMINI_API_KEY',
        'GEMINI_MODEL',
        'FIREBASE_PROJECT_ID',
        'FIREBASE_CLIENT_EMAIL',
        'FIREBASE_PRIVATE_KEY',
        'FIREBASE_SERVICE_ACCOUNT_JSON',
      ];
      for (const k of serverEnvKeys) {
        const val = loadDevEnvKey(k);
        if (val && !process.env[k]) process.env[k] = val;
      }

      const mountVercelRoute = (
        route: string,
        fn: (req: never, res: never) => Promise<void>,
      ) => {
        server.middlewares.use(route, (req, res) => {
          const urlObj = new URL(req.url || '/', 'http://localhost');
          const query: Record<string, string> = {};
          urlObj.searchParams.forEach((v, k) => {
            query[k] = v;
          });

          const chunks: string[] = [];
          let total = 0;
          req.setEncoding('utf8');
          req.on('data', (chunk: string) => {
            total += Buffer.byteLength(chunk, 'utf8');
            if (total <= 2 * 1024 * 1024) chunks.push(chunk);
          });
          req.on('end', async () => {
            if (total > 2 * 1024 * 1024) {
              res.statusCode = 413;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Request payload too large.' }));
              return;
            }
            let body: unknown = {};
            if (chunks.length > 0) {
              try {
                body = JSON.parse(chunks.join(''));
              } catch {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'Invalid JSON request body.' }));
                return;
              }
            }
            const vercelReq = Object.assign(req, { query, body });
            const vercelRes = {
              statusCode: 200,
              setHeader(k: string, v: string) {
                res.setHeader(k, v);
              },
              status(code: number) {
                res.statusCode = code;
                return vercelRes;
              },
              json(payload: unknown) {
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(payload));
              },
            };
            try {
              await fn(vercelReq as never, vercelRes as never);
            } catch {
              if (!res.writableEnded) {
                res.statusCode = 500;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'Internal server error.' }));
              }
            }
          });
        });
      };

      mountVercelRoute('/api/auth', handleAuthRoute);
      mountVercelRoute('/api/business', handleBusinessRoute);
      mountVercelRoute('/api/inventory', handleInventoryRoute);
      mountVercelRoute('/api/commerce', handleCommerceRoute);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localPromoApiPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // Split Firebase auth client into its own chunk
          'firebase-auth': ['firebase/app', 'firebase/auth'],
          // Split Zod and lucide-react (heavy icon set) separately
          vendor: ['zod', 'lucide-react'],
        },
      },
    },
  },
});
