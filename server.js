'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// Minimal .env loader (no external dependencies required)
function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.join(__dirname, '.env'));

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '127.0.0.1';
const APP_NAME = process.env.APP_NAME || 'Mood and Stress Journal';
const DEFAULT_THEME = process.env.DEFAULT_THEME === 'dark' ? 'dark' : 'light';
const ENABLE_DEMO_SEED = process.env.ENABLE_DEMO_SEED !== 'false';
const ROOT_DIR = path.resolve(__dirname);

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error(`Invalid PORT value: "${process.env.PORT}". Must be 1-65535.`);
  process.exit(1);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const BLOCKED_FILES = new Set([
  '/.env',
  '/.env.local',
  '/.env.example',
  '/.gitignore',
  '/server.js',
  '/package.json',
  '/README.md',
]);

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}

function sendJson(res, statusCode, payload) {
  setSecurityHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function resolveSafePath(requestPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return null;
  }
  const normalized = path.posix.normalize(decoded);
  if (normalized.includes('..') || normalized.startsWith('/.git')) {
    return null;
  }
  if (BLOCKED_FILES.has(normalized)) {
    return null;
  }
  const relativePath = normalized === '/' ? 'index.html' : normalized.replace(/^\/+/, '');
  const absolutePath = path.resolve(ROOT_DIR, relativePath);
  if (!absolutePath.startsWith(ROOT_DIR + path.sep) && absolutePath !== path.join(ROOT_DIR, 'index.html')) {
    return null;
  }
  return absolutePath;
}

const server = http.createServer((req, res) => {
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  } catch {
    sendJson(res, 400, { error: 'Invalid request URL' });
    return;
  }

  const pathname = parsedUrl.pathname;

  if (pathname === '/api/health') {
    sendJson(res, 200, {
      status: 'ok',
      app: APP_NAME,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  if (pathname === '/api/config') {
    sendJson(res, 200, {
      appName: APP_NAME,
      defaultTheme: DEFAULT_THEME,
      enableDemoSeed: ENABLE_DEMO_SEED,
    });
    return;
  }

  const filePath = resolveSafePath(pathname);
  if (!filePath) {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }

  fs.stat(filePath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      // SPA fallback for extensionless routes
      if (!path.extname(pathname)) {
        const indexPath = path.join(ROOT_DIR, 'index.html');
        fs.readFile(indexPath, (readErr, data) => {
          if (readErr) {
            sendJson(res, 500, { error: 'Failed to load application' });
            return;
          }
          setSecurityHeaders(res);
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(method === 'HEAD' ? undefined : data);
        });
        return;
      }
      sendJson(res, 404, { error: 'File not found' });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    setSecurityHeaders(res);
    res.writeHead(200, { 'Content-Type': contentType });
    if (method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'Failed to read file' });
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`${APP_NAME} running at http://${HOST}:${PORT}`);
});
