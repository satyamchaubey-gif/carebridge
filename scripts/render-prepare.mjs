import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CORE_DIR = path.join(ROOT_DIR, 'services', 'carebridge-core');
const LOCAL_GG_DIR = path.join(ROOT_DIR, '.graft-bin');
const LOCAL_GG_BIN = path.join(LOCAL_GG_DIR, 'gg');

function hasGgBinary() {
  const candidates = [
    process.env.GG_BIN,
    LOCAL_GG_BIN,
    '/usr/local/bin/gg',
    path.join(os.homedir(), '.grft', 'bin', 'gg'),
  ].filter(Boolean);
  return candidates.some((p) => fs.existsSync(p));
}

function run(cmd, cwd = ROOT_DIR) {
  console.log(`[CareBridge Prepare] > ${cmd}`);
  execSync(cmd, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'development' },
  });
}

function ensureBackendBuilt() {
  const hasPglite = fs.existsSync(path.join(CORE_DIR, 'node_modules', '@electric-sql', 'pglite'));
  const hasTsc = fs.existsSync(path.join(CORE_DIR, 'node_modules', '.bin', 'tsc'));
  if (!hasPglite || !hasTsc) {
    const hasLock = fs.existsSync(path.join(CORE_DIR, 'package-lock.json'));
    run(hasLock ? 'npm ci --include=dev' : 'npm install --include=dev', CORE_DIR);
  }
  run('npm run build', CORE_DIR);
}

function ensureLinuxGatewayBinary() {
  if (process.env.SKIP_GG_DOWNLOAD === '1') {
    console.log('[CareBridge Prepare] SKIP_GG_DOWNLOAD=1; skipping gateway download.');
    return;
  }

  if (hasGgBinary()) {
    console.log('[CareBridge Prepare] Graftcode Gateway binary already available.');
    return;
  }

  if (process.platform !== 'linux') {
    console.log('[CareBridge Prepare] Non-Linux platform without gg; skipping auto-download.');
    return;
  }

  const arch = process.arch === 'arm64' ? 'arm64' : 'amd64';
  const url = `https://github.com/grft-dev/graftcode-gateway/releases/latest/download/gg_linux_${arch}.tar.gz`;
  fs.mkdirSync(LOCAL_GG_DIR, { recursive: true });
  const tgzPath = path.join(LOCAL_GG_DIR, `gg_linux_${arch}.tar.gz`);
  const extractDir = path.join(LOCAL_GG_DIR, 'extract');
  fs.rmSync(extractDir, { recursive: true, force: true });
  fs.mkdirSync(extractDir, { recursive: true });

  console.log(`[CareBridge Prepare] Downloading Graftcode Gateway (${arch}) from ${url}...`);
  execSync(`curl -fsSL "${url}" -o "${tgzPath}" && tar -xzf "${tgzPath}" -C "${extractDir}"`, {
    stdio: 'inherit',
  });

  const walkFindGg = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const hit = walkFindGg(full);
        if (hit) return hit;
      } else if (entry.name === 'gg') {
        return full;
      }
    }
    return null;
  };

  const extracted = walkFindGg(extractDir);
  if (!extracted) {
    throw new Error('Downloaded Graftcode Gateway archive did not contain gg binary');
  }

  fs.copyFileSync(extracted, LOCAL_GG_BIN);
  fs.chmodSync(LOCAL_GG_BIN, 0o755);
  fs.rmSync(tgzPath, { force: true });
  fs.rmSync(extractDir, { recursive: true, force: true });
  console.log(`[CareBridge Prepare] Installed Graftcode Gateway at ${LOCAL_GG_BIN}`);
}

export function prepareProductionAssets() {
  ensureBackendBuilt();
  ensureLinuxGatewayBinary();
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  prepareProductionAssets();
}
