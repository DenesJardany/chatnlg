import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './src/store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const ASSETS_DIR = path.join(__dirname, 'assets');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 5 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(reqPath, res) {
  const cleanPath = reqPath.split('?')[0];
  let filePath;

  if (cleanPath.startsWith('/assets/')) {
    const rel = cleanPath.replace(/^\/assets\//, '');
    filePath = path.join(ASSETS_DIR, rel);
    if (!filePath.startsWith(ASSETS_DIR)) {
      sendJson(res, 403, { error: 'Forbidden' });
      return;
    }
  } else {
    const rel = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
    filePath = path.join(PUBLIC_DIR, rel);
    if (!filePath.startsWith(PUBLIC_DIR)) {
      sendJson(res, 403, { error: 'Forbidden' });
      return;
    }
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // Fallback to index.html for SPA routes
    const fallback = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(fallback)) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(fallback).pipe(res);
      return;
    }
    sendJson(res, 404, { error: 'Not found' });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

export function createAppServer({ dataDir = path.join(__dirname, 'data') } = {}) {
  const store = new Store(dataDir);
  const sseClients = new Set();

  function broadcast(event, data) {
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(frame);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    try {
      if (req.method === 'GET' && pathname === '/api/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive'
        });
        res.write('event: connected\ndata: {}\n\n');
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
      }

      if (req.method === 'GET' && pathname === '/api/bootstrap') {
        const userId = url.searchParams.get('userId') || 'u-njanos';
        const state = store.getStateForUser(userId);
        return sendJson(res, 200, state);
      }

      if (req.method === 'GET' && pathname === '/api/users') {
        return sendJson(res, 200, {
          school: store.data.school,
          users: store.data.users
        });
      }

      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const body = await readBody(req);
        const user = store.loginOrRegister(body);
        broadcast('sync', { reason: 'user_login' });
        return sendJson(res, 200, { user, state: store.getStateForUser(user.id) });
      }

      if (req.method === 'POST' && pathname === '/api/teams') {
        const body = await readBody(req);
        const team = store.createTeam(body);
        broadcast('sync', { reason: 'team_created', teamId: team.id });
        return sendJson(res, 201, { team });
      }

      if (req.method === 'POST' && pathname === '/api/teams/join') {
        const body = await readBody(req);
        const team = store.joinTeam(body);
        broadcast('sync', { reason: 'team_joined', teamId: team.id });
        return sendJson(res, 200, { team });
      }

      if (req.method === 'POST' && pathname === '/api/teams/hide') {
        const body = await readBody(req);
        const team = store.toggleHideTeam(body);
        return sendJson(res, 200, { team });
      }

      if (req.method === 'POST' && pathname === '/api/posts') {
        const body = await readBody(req);
        const post = store.createPost(body);
        broadcast('sync', { reason: 'post_created', teamId: post.teamId, postId: post.id });
        return sendJson(res, 201, { post });
      }

      if (req.method === 'POST' && pathname === '/api/posts/reply') {
        const body = await readBody(req);
        const result = store.addReply(body);
        broadcast('sync', { reason: 'post_replied', postId: result.post.id });
        return sendJson(res, 201, result);
      }

      if (req.method === 'POST' && pathname === '/api/posts/react') {
        const body = await readBody(req);
        const post = store.toggleReaction(body);
        broadcast('sync', { reason: 'post_reacted', postId: post.id });
        return sendJson(res, 200, { post });
      }

      if (req.method === 'POST' && pathname === '/api/chats/open') {
        const body = await readBody(req);
        const result = store.openOrCreateChat(body);
        broadcast('sync', { reason: 'chat_opened', chatId: result.chat.id });
        return sendJson(res, 200, result);
      }

      if (req.method === 'POST' && pathname === '/api/chats/message') {
        const body = await readBody(req);
        const result = store.sendMessage(body);
        broadcast('sync', { reason: 'message_sent', chatId: result.chat.id });
        return sendJson(res, 201, result);
      }

      if (req.method === 'POST' && pathname === '/api/sheets') {
        const body = await readBody(req);
        const sheet = store.saveSheet(body);
        broadcast('sync', { reason: 'sheet_saved', sheetId: sheet.id });
        return sendJson(res, 200, { sheet });
      }

      if (req.method === 'POST' && pathname === '/api/sheets/publish') {
        const body = await readBody(req);
        const result = store.publishSheetToTeam(body);
        broadcast('sync', { reason: 'sheet_published', sheetId: result.sheet.id, teamId: result.post.teamId });
        return sendJson(res, 200, result);
      }

      if (req.method === 'POST' && pathname === '/api/sheets/clone') {
        const body = await readBody(req);
        const sheet = store.cloneSheetForUser(body);
        return sendJson(res, 201, { sheet });
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: 'API route not found' });
      }

      serveStatic(pathname, res);
    } catch (err) {
      sendJson(res, 400, { error: err.message || 'Bad request' });
    }
  });

  return { server, store };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const PORT = Number(process.env.PORT || 3000);
  const { server } = createAppServer();
  server.listen(PORT, () => {
    console.log(`ChatNLG server running at http://localhost:${PORT}`);
  });
}
