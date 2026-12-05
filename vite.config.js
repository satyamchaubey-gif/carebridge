import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import http2 from 'node:http2';
import http from 'node:http';

const H2C_UPSTREAMS = {
  '/carebridge/h2': process.env.GRAFT_H2_UPSTREAM || 'http://127.0.0.1:8989',
};

const FORBIDDEN_H2_REQUEST_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-connection',
  'transfer-encoding',
  'upgrade',
  'host',
  'http2-settings',
]);

function buildH2RequestHeaders(req, alias) {
  let remainder = (req.url || '').slice(alias.length);
  if (remainder === '/') remainder = '';
  const cleanHeaders = {};
  for (const [k, v] of Object.entries(req.headers || {})) {
    const lower = k.toLowerCase();
    if (!FORBIDDEN_H2_REQUEST_HEADERS.has(lower) && !k.startsWith(':') && v !== undefined) {
      cleanHeaders[lower] = v;
    }
  }
  return {
    ':method': req.method || 'GET',
    ':path': `/h2${remainder}`,
    ...cleanHeaders,
  };
}

function buildHttp1ResponseHeaders(h2Headers) {
  const out = {};
  for (const [k, v] of Object.entries(h2Headers || {})) {
    if (!k.startsWith(':') && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

const h2Sessions = new Map();

function getH2Session(targetUrl) {
  const existing = h2Sessions.get(targetUrl);
  if (existing && !existing.closed && !existing.destroyed) {
    return existing;
  }
  const client = http2.connect(targetUrl);
  client.on('error', () => {
    h2Sessions.delete(targetUrl);
  });
  client.on('close', () => {
    if (h2Sessions.get(targetUrl) === client) {
      h2Sessions.delete(targetUrl);
    }
  });
  h2Sessions.set(targetUrl, client);
  return client;
}

function graftH2cProxyPlugin() {
  return {
    name: 'graft-h2c-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url || '';

        // Optional UGM contract inspector bridge for the Graftcode Inspector UI
        if (url === '/graft-ugm') {
          const upstreamReq = http.get('http://127.0.0.1:8080/libraries', (upstreamRes) => {
            res.writeHead(upstreamRes.statusCode || 200, {
              'Content-Type': 'application/json',
            });
            upstreamRes.pipe(res);
          });
          upstreamReq.on('error', (err) => {
            res.statusCode = 502;
            res.end(JSON.stringify({ error: String(err) }));
          });
          return;
        }

        const alias = Object.keys(H2C_UPSTREAMS).find((a) => url.startsWith(a));
        if (!alias) return next();

        const target = H2C_UPSTREAMS[alias];
        const client = getH2Session(target);
        const upstream = client.request(buildH2RequestHeaders(req, alias));
        req.pipe(upstream);

        upstream.on('response', (headers) => {
          res.writeHead(Number(headers[':status']) || 200, buildHttp1ResponseHeaders(headers));
          upstream.pipe(res);
        });

        upstream.on('error', (err) => {
          if (!res.headersSent) {
            res.statusCode = 502;
            res.end(String(err));
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    basicSsl(),
    nodePolyfills({
      globals: { Buffer: true, global: true, process: true },
    }),
    graftH2cProxyPlugin(),
  ],
  optimizeDeps: {
    esbuildOptions: {
      target: 'esnext',
    },
  },
  build: {
    target: 'esnext',
  },
  server: {
    https: true,
    proxy: {},
    strictPort: true,
    port: 5173,
    host: '0.0.0.0',
  },
});
