import http from 'node:http';
import http2 from 'node:http2';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { spawn, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { prepareProductionAssets } from '../scripts/render-prepare.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const MODULES_DIR = path.join(ROOT_DIR, 'services', 'carebridge-core');

const PORT = Number(process.env.PORT || 10000);
const GG_WS_PORT = Number(process.env.GG_WS_PORT || 8080);
const GG_HTTP_PORT = Number(process.env.GG_HTTP_PORT || 8081);
const GG_H2_PORT = Number(process.env.GG_H2_PORT || 8989);
const H2_UPSTREAM = `http://127.0.0.1:${GG_H2_PORT}`;
const UGM_UPSTREAM = `http://127.0.0.1:${GG_WS_PORT}/libraries`;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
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

function resolveGgBinary() {
  const candidates = [
    process.env.GG_BIN,
    path.join(ROOT_DIR, '.graft-bin', 'gg'),
    '/usr/local/bin/gg',
    path.join(os.homedir(), '.grft', 'bin', 'gg'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return 'gg';
}

function probePort(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host });
    socket.setTimeout(1000);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      resolve(false);
    });
  });
}

let ggProcess = null;
let ggReady = false;
let shuttingDown = false;

function startGraftGateway() {
  if (process.env.SKIP_GG === '1') {
    ggReady = true;
    return;
  }

  const hasBackendDist = fs.existsSync(path.join(MODULES_DIR, 'dist', 'index.js'));
  const hasFrontendDist = fs.existsSync(path.join(DIST_DIR, 'index.html'));
  const resolved = resolveGgBinary();
  if (!hasBackendDist || (resolved === 'gg' && !fs.existsSync('/usr/local/bin/gg'))) {
    try {
      prepareProductionAssets();
    } catch (err) {
      console.error('[CareBridge Prod] Pre-flight prepare warning:', err);
    }
  }
  if (!hasFrontendDist) {
    try {
      console.log('[CareBridge Prod] dist/index.html missing; building frontend bundle...');
      execSync('npx vite build', { cwd: ROOT_DIR, stdio: 'inherit' });
    } catch (err) {
      console.error('[CareBridge Prod] Frontend build fallback warning:', err);
    }
  }

  const ggBin = resolveGgBinary();
  console.log(`[CareBridge Prod] Starting Graftcode Gateway (${ggBin}) hosting ${MODULES_DIR}`);

  const args = [
    '--runtime', 'nodejs',
    '--modules', MODULES_DIR,
    '--port', String(GG_WS_PORT),
    '--httpPort', String(GG_HTTP_PORT),
    '--http2Server=1',
    '--http2Port', String(GG_H2_PORT),
    '--useContext=1',
    '--corsAllowedOrigins=*',
  ];

  const childEnv = { ...process.env };
  if (!childEnv.DATABASE_URL && !childEnv.PGHOST && !childEnv.PGDATABASE && !childEnv.USE_EMBEDDED_DB) {
    childEnv.USE_EMBEDDED_DB = 'true';
  }
  if (process.platform === 'linux' && !childEnv.DOTNET_SYSTEM_GLOBALIZATION_INVARIANT) {
    childEnv.DOTNET_SYSTEM_GLOBALIZATION_INVARIANT = '1';
  }

  ggProcess = spawn(ggBin, args, {
    cwd: ROOT_DIR,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  ggProcess.stdout.on('data', (chunk) => {
    const line = chunk.toString().trim();
    if (line) console.log(`[gg] ${line}`);
  });
  ggProcess.stderr.on('data', (chunk) => {
    const line = chunk.toString().trim();
    if (line) console.error(`[gg:err] ${line}`);
  });

  ggProcess.on('exit', (code, signal) => {
    ggReady = false;
    console.warn(`[CareBridge Prod] Graftcode Gateway exited (code=${code}, signal=${signal})`);
    if (!shuttingDown) {
      setTimeout(() => {
        if (!shuttingDown) startGraftGateway();
      }, 2000);
    }
  });
}

async function pollGatewayReadiness() {
  while (!shuttingDown) {
    const [wsUp, h2Up] = await Promise.all([
      probePort(GG_WS_PORT),
      probePort(GG_H2_PORT),
    ]);
    ggReady = wsUp && h2Up;
    await new Promise((r) => setTimeout(r, ggReady ? 5000 : 500));
  }
}

const h2Sessions = new Map();

function getH2Session(targetUrl) {
  const existing = h2Sessions.get(targetUrl);
  if (existing && !existing.closed && !existing.destroyed) {
    return existing;
  }
  const client = http2.connect(targetUrl);
  client.on('error', () => h2Sessions.delete(targetUrl));
  client.on('close', () => {
    if (h2Sessions.get(targetUrl) === client) h2Sessions.delete(targetUrl);
  });
  h2Sessions.set(targetUrl, client);
  return client;
}

function buildH2RequestHeaders(req, alias) {
  let remainder = (req.url || '').split('?')[0].slice(alias.length);
  const qIdx = (req.url || '').indexOf('?');
  const qs = qIdx >= 0 ? (req.url || '').slice(qIdx) : '';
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
    ':path': `/h2${remainder}${qs}`,
    ...cleanHeaders,
  };
}

function buildHttp1ResponseHeaders(h2Headers) {
  const out = {};
  for (const [k, v] of Object.entries(h2Headers || {})) {
    if (!k.startsWith(':') && v !== undefined) out[k] = v;
  }
  return out;
}

function serveStaticFile(req, res) {
  const rawPath = (req.url || '/').split('?')[0];
  let safeRel = decodeURIComponent(rawPath).replace(/^\/+/, '');
  if (!safeRel) safeRel = 'index.html';

  let filePath = path.resolve(DIST_DIR, safeRel);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Build output dist/index.html not found');
    return;
  }

  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl = filePath.includes(`${path.sep}assets${path.sep}`)
    ? 'public, max-age=31536000, immutable'
    : 'no-cache';

  const rangeHeader = req.headers.range;
  if (rangeHeader && (ext === '.mp4' || ext === '.webm')) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader);
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
      if (start <= end && start < stat.size) {
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(end - start + 1),
          'Content-Type': contentType,
          'Cache-Control': cacheControl,
        });
        if (req.method === 'HEAD') return res.end();
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': String(stat.size),
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheControl,
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer((req, res) => {
  const url = req.url || '/';

  if (url === '/healthz' || url === '/healthz/') {
    const code = ggReady ? 200 : 503;
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: ggReady ? 'ok' : 'starting',
        service: 'carebridge-graftcode',
        gatewayReady: ggReady,
        h2Port: GG_H2_PORT,
      })
    );
    return;
  }

  if (url === '/graft-ugm') {
    const upstreamReq = http.get(UGM_UPSTREAM, (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode || 200, { 'Content-Type': 'application/json' });
      upstreamRes.pipe(res);
    });
    upstreamReq.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: String(err) }));
      }
    });
    return;
  }

  if (url.startsWith('/carebridge/h2')) {
    const client = getH2Session(H2_UPSTREAM);
    const upstream = client.request(buildH2RequestHeaders(req, '/carebridge/h2'));
    req.pipe(upstream);

    upstream.on('response', (headers) => {
      res.writeHead(Number(headers[':status']) || 200, buildHttp1ResponseHeaders(headers));
      upstream.pipe(res);
    });

    upstream.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain' });
        res.end(String(err));
      }
    });
    return;
  }

  serveStaticFile(req, res);
});

startGraftGateway();
pollGatewayReadiness();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[CareBridge Prod] Listening on http://0.0.0.0:${PORT} (Graftcode H2 proxy -> ${H2_UPSTREAM})`);
});

function shutdown(signal) {
  shuttingDown = true;
  console.log(`[CareBridge Prod] Received ${signal}, shutting down...`);
  for (const session of h2Sessions.values()) {
    try { session.close(); } catch {}
  }
  server.close(() => {
    if (ggProcess && !ggProcess.killed) {
      ggProcess.kill('SIGTERM');
    }
    process.exit(0);
  });
  setTimeout(() => {
    if (ggProcess && !ggProcess.killed) ggProcess.kill('SIGKILL');
    process.exit(0);
  }, 4000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
