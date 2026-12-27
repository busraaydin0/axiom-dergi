// Canlı kurulum testi: tek uygulama, demo hesap yok.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dergi-prod-'));
const password = crypto.randomBytes(12).toString('hex');
fs.mkdirSync(path.join(dir, 'dist', 'assets'), { recursive: true });
fs.writeFileSync(path.join(dir, 'dist', 'index.html'), '<div id="root"></div>');
Object.assign(process.env, {
  NODE_ENV: 'production', NO_LISTEN: '1', DATA_DIR: path.join(dir, 'data'), CLIENT_DIST: path.join(dir, 'dist'),
  ADMIN_EMAIL: 'yonetici@ornek.test', ADMIN_PASSWORD: password, SITE_URL: 'https://axiom.test',
});
let code = 0; let server;
try {
  const { createApp } = await import('../src/index.js');
  server = createApp().listen(0);
  const base = `http://localhost:${server.address().port}`;
  const login = (email, pw) => fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pw }) });
  for (const p of ['/', '/makaleler/6', '/panel/admin']) assert.match(await (await fetch(base + p)).text(), /id="root"/);
  assert.equal((await fetch(`${base}/api/yok`)).status, 404);
  assert.equal((await fetch(`${base}/assets/yok.js`)).status, 404);
  assert.equal((await login('admin@ornek.org', 'demo1234')).status, 401);
  const ok = await login('yonetici@ornek.test', password);
  assert.equal(ok.status, 200);
  const { token } = await ok.json();
  const st = await (await fetch(`${base}/api/admin/settings`, { headers: { Authorization: `Bearer ${token}` } })).json();
  assert.equal(st.site_url, 'https://axiom.test');
  assert.ok(fs.existsSync(path.join(dir, 'data', 'data.sqlite')));
  console.log('✓ Canlı kurulum: tek uygulama, demo hesap yok, veriler DATA_DIR içinde');
} catch (e) { console.error('CANLI KURULUM TESTİ BAŞARISIZ:', e); code = 1; }
server?.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(code);
