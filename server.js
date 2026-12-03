'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const DEFAULT_SETTINGS = { threshold: 0.025, gain: 2.5, size: 440, side: 'right', bottom: 0, inset: 20, motion: 0.7, yaw: 90, tilt: 0, upAxis: 'z', tint: 'painted' };
function createServer() {
  const clients = new Set();
  let owner = null;
  let lastInput = 0;
  let state = { level: 0, active: false, settings: { ...DEFAULT_SETTINGS } };
  function send(client, event, data) { client.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); }
  function broadcast() { for (const client of clients) send(client, 'state', state); }
  function clearInput() { owner = null; state = { ...state, level: 0, active: false }; broadcast(); }
  const timer = setInterval(() => {
    if (owner && Date.now() - lastInput > 1500) clearInput();
    for (const client of clients) client.write(': keepalive\n\n');
  }, 500);
  timer.unref();
  const files = {
    '/paint.js': ['paint.js', 'text/javascript'],
    '/model.stl': ['model.stl', 'application/octet-stream'],
    '/vendor/three.module.js': ['vendor/three.module.js', 'text/javascript'],
    '/vendor/STLLoader.js': ['vendor/STLLoader.js', 'text/javascript'],
    '/': ['control.html', 'text/html'], '/control.js': ['control.js', 'text/javascript'],
    '/control.css': ['control.css', 'text/css'], '/meter-worklet.js': ['meter-worklet.js', 'text/javascript'], '/overlay.html': ['overlay.html', 'text/html'],
    '/overlay.js': ['overlay.js', 'text/javascript'], '/mascot.css': ['mascot.css', 'text/css'],
    '/model.js': ['model.js', 'text/javascript'],
  };
  const server = http.createServer(async (req, res) => {
    const port = server.address().port;
    const allowedHosts = [`127.0.0.1:${port}`, `localhost:${port}`];
    if (!allowedHosts.includes(req.headers.host)) { res.writeHead(403).end('Local access only'); return; }
    const url = new URL(req.url, `http://${req.headers.host}`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.method === 'GET' && url.pathname === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Connection': 'keep-alive' });
      clients.add(res);
      send(res, 'state', state);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
      if (req.headers.origin !== `http://${req.headers.host}` || !req.headers['content-type']?.startsWith('application/json')) {
        res.writeHead(403).end('Same-origin JSON required'); return;
      }
      let body = '';
      try {
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 4096) { res.writeHead(413).end(); return; }
        }
        const data = JSON.parse(body);
        if (!data || typeof data !== 'object') throw Error('Invalid body');
        let reply = {};
        if (url.pathname === '/api/start') {
          if (owner && Date.now() - lastInput < 1500) { res.writeHead(409).end('別の操作画面がマイクを使用中です'); return; }
          owner = randomUUID(); lastInput = Date.now(); reply = { token: owner };
          state = { ...state, active: true, level: 0 };
        } else if (url.pathname === '/api/level' || url.pathname === '/api/stop') {
          if (!owner || data.token !== owner) { res.writeHead(409).end('操作権が切れました。マイクを再接続してください'); return; }
          if (url.pathname === '/api/stop') clearInput();
          else {
            if (!Number.isFinite(data.level) || data.level < 0 || data.level > 1) throw Error('Invalid level');
            state = { ...state, active: true, level: data.level }; lastInput = Date.now();
          }
        } else if (url.pathname === '/api/settings') {
          const limits = { threshold: [0.001, 0.2], gain: [0.5, 8], size: [120, 600], bottom: [0, 300], inset: [0, 300], motion: [0, 1], yaw: [-180,180], tilt: [-90,90] };
          const next = { ...state.settings };
          for (const [key, [min, max]] of Object.entries(limits)) {
            if (Object.hasOwn(data, key)) {
              if (!Number.isFinite(data[key]) || data[key] < min || data[key] > max) throw Error(`Invalid ${key}`);
              next[key] = data[key];
            }
          }
          for (const [key, allowed] of Object.entries({upAxis:['z','y'],tint:['jade','silver','painted']})) {
            if(Object.hasOwn(data,key)){if(!allowed.includes(data[key]))throw Error('Invalid '+key);next[key]=data[key];}
          }
          if (Object.hasOwn(data, 'side')) {
            if (!['left', 'right'].includes(data.side)) throw Error('Invalid side');
            next.side = data.side;
          }
          state = { ...state, settings: next };
        } else { res.writeHead(404).end(); return; }
        broadcast(); res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(reply));
      } catch { if (!res.writableEnded) res.writeHead(400).end('Invalid request'); }
      return;
    }
    if (req.method !== 'GET' || !files[url.pathname]) { res.writeHead(404).end('Not found'); return; }
    const [file, type] = files[url.pathname];
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
    fs.createReadStream(path.join(__dirname, 'web', file)).pipe(res);
  });
  server.on('close', () => { clearInterval(timer); for (const client of clients) client.end(); });
  server.stopStreams = () => { for (const client of clients) client.end(); clients.clear(); };
  return server;
}
if (require.main === module) {
  const port = Number(process.env.MASCOT_PORT || 18765);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('MASCOT_PORT must be 1024–65535');
  const server = createServer();
  server.on('error', error => { console.error(error.code === 'EADDRINUSE' ? `ポート ${port} は使用中です。起動済みのツールを確認してください。` : error.message); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => console.log(`STL 3D Mascot\n操作画面: http://127.0.0.1:${port}/\nOBS: http://127.0.0.1:${port}/overlay.html\n終了: Ctrl+C`));
}
module.exports = { createServer };
