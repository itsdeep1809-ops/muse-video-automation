// Local-only proxy + static server. Your MODEL_API_KEY stays in YOUR environment.
// Usage: MODEL_API_KEY=... node server/proxy.mjs   then open http://localhost:8787
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.PORT || 8787);
const key = process.env.MODEL_API_KEY || '';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.md': 'text/plain' };

const server = http.createServer(async (req, res) => {
  // Local development CORS only. Do not expose this server publicly with a key in it.
  res.setHeader('Access-Control-Allow-Origin', 'http://localhost:8787');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.writeHead(204).end();

  if (req.url.startsWith('/v1/videos')) {
    if (!key) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'MODEL_API_KEY is not set in the proxy environment.' }));
    }
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const upstream = await fetch(`https://api.meta.ai${req.url}`, {
        method: req.method,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: req.method === 'POST' ? Buffer.concat(chunks) : undefined
      });
      const body = Buffer.from(await upstream.arrayBuffer());
      res.writeHead(upstream.status, {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
        'Content-Length': body.length
      });
      return res.end(body);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: `Upstream request failed: ${err.message}` }));
    }
  }

  const path = req.url === '/' ? '/index.html' : req.url.split('?')[0];
  const file = normalize(join(root, path));
  if (!file.startsWith(root)) return res.writeHead(403).end('Forbidden');
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404).end('Not found');
  }
});
server.listen(port, '127.0.0.1', () => {
  console.log(`Muse Video Automation: http://localhost:${port}`);
  console.log(key ? 'MODEL_API_KEY loaded from environment (value not shown).' : 'No MODEL_API_KEY set: app-assisted mode only.');
});
