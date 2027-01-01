// Gerçek gönderim testi: yerel sahte SMTP sunucusu ve taklit Brevo yanıtı. Dışarı mail gitmez.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dergi-mail-'));
Object.assign(process.env, { NO_LISTEN: '1', DATA_DIR: dir });
for (const k of ['MAIL_MODE', 'MAIL_PROVIDER', 'MAIL_FROM', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'BREVO_API_KEY']) delete process.env[k];

const inbox = []; let refuse = false;
const smtp = net.createServer((s) => {
  let buf = '', data = null; const say = (l) => s.write(`${l}\r\n`);
  say('220 test');
  s.on('error', () => {});
  s.on('data', (d) => {
    buf += d;
    for (let i; (i = buf.indexOf('\r\n')) >= 0;) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (data) { if (line === '.') { inbox.push(data); data = null; say('250 ok'); } else data.lines.push(line); continue; }
      const c = line.toUpperCase();
      if (c.startsWith('RCPT')) { if (refuse) say('451 sonra deneyin'); else { s.rcpt = line; say('250 ok'); } }
      else if (c === 'DATA') { data = { rcpt: s.rcpt, lines: [] }; say('354 go'); }
      else if (c === 'QUIT') { say('221 bye'); s.end(); }
      else say('250 ok');
    }
  });
});
let code = 0, server;
const realFetch = globalThis.fetch;
try {
  await new Promise(r => smtp.listen(0, '127.0.0.1', r));
  const { createApp } = await import('../src/index.js');
  const { get, setSetting, tx } = await import('../src/db/index.js');
  const { sendTemplateMail, flushOutbox, MAX_TRIES } = await import('../src/services/mailService.js');
  server = createApp().listen(0);
  const base = `http://localhost:${server.address().port}/api`;
  const api = async (method, url, token, body) => { const r = await realFetch(base + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) }); return { status: r.status, data: await r.json() }; };
  const admin = (await api('POST', '/auth/login', '', { email: 'admin@ornek.org', password: 'demo1234' })).data.token;
  const row = (id) => get('SELECT * FROM mail_outbox WHERE id=?', id);
  const send = (to) => sendTemplateMail('submission_received', to, { name: 'Ayşe', article_title: 'Başlık' });
  const settle = async () => { await new Promise(r => setImmediate(r)); await flushOutbox(); };

  const old = send('kisi@dergi.example.edu'); await settle();
  assert.equal(row(old).status, 'simulated');
  // Ayar eksikken live seçmek mail göndermez
  assert.equal((await api('PUT', '/admin/settings', admin, { mail_mode: 'live' })).status, 200);
  assert.match((await api('GET', '/admin/mail-status', admin)).data.problem, /Gönderen/);
  assert.equal(row(send('kisi@dergi.example.edu')).status, 'simulated');

  assert.equal((await api('PUT', '/admin/settings', admin, { mail_from: 'bozuk' })).status, 400);
  await api('PUT', '/admin/settings', admin, { mail_from: 'noreply@axiom-dergi.edu', smtp_host: '127.0.0.1', smtp_port: String(smtp.address().port), smtp_user: '' });
  assert.equal((await api('GET', '/admin/mail-status', admin)).data.ready, true);
  const a = send('kisi@dergi.example.edu'); await settle();
  assert.equal(row(a).status, 'sent'); assert.ok(row(a).sent_at);
  assert.equal(inbox.length, 1, 'eski simülasyon mailleri yollanmaz');
  assert.match(inbox[0].rcpt, /kisi@dergi\.example\.edu/);
  assert.match(inbox[0].lines.join('\n'), /From: Axiom <noreply@axiom-dergi\.edu>/);
  const demo = send('yazar@ornek.org'); await settle();
  assert.equal(row(demo).status, 'skipped'); assert.equal(inbox.length, 1);
  // Geri alınan işlemin maili gitmez
  assert.throws(() => tx(() => { send('kisi@dergi.example.edu'); throw new Error('iptal'); })); await settle();
  assert.equal(inbox.length, 1);
  console.log('✓ SMTP: noreply adresinden gidiyor; örnek adrese, eski ve geri alınan maillere gönderim yok');

  refuse = true;
  const f = send('kisi@dergi.example.edu'); await settle();
  for (let i = 1; i < MAX_TRIES; i++) await flushOutbox();
  assert.equal(row(f).status, 'failed'); assert.match(row(f).error, /451/);
  refuse = false;
  assert.equal((await api('POST', `/admin/mail-outbox/${f}/retry`, admin)).status, 200);
  await settle(); assert.equal(row(f).status, 'sent');
  assert.equal((await api('POST', '/admin/mail-test', admin, { to: 'admin@ornek.org' })).status, 400);
  assert.equal((await api('POST', '/admin/mail-test', admin, { to: 'ben@dergi.example.edu' })).status, 200);
  console.log('✓ Hatalı gönderim yeniden deneniyor; deneme maili çalışıyor');

  const calls = [];
  globalThis.fetch = async (u, o) => { calls.push([String(u), o]); return new Response('{"messageId":"1"}', { status: 201 }); };
  await api('PUT', '/admin/settings', admin, { mail_provider: 'brevo', brevo_api_key: 'test-anahtar' });
  assert.equal((await api('GET', '/admin/settings', admin)).data.brevo_api_key, '********');
  const b = send('kisi@dergi.example.edu'); await settle();
  assert.equal(row(b).status, 'sent');
  const sent = JSON.parse(calls[0][1].body);
  assert.equal(calls[0][0], 'https://api.brevo.com/v3/smtp/email'); assert.equal(calls[0][1].headers['api-key'], 'test-anahtar');
  assert.deepEqual(sent.sender, { name: 'Axiom', email: 'noreply@axiom-dergi.edu' }); assert.deepEqual(sent.to, [{ email: 'kisi@dergi.example.edu' }]);
  globalThis.fetch = async () => new Response('{"message":"Key not found"}', { status: 401 });
  const bad = send('kisi@dergi.example.edu'); await settle();
  assert.match(row(bad).error, /Key not found/);
  setSetting('mail_mode', 'simulate'); process.env.MAIL_MODE = 'live';
  assert.equal((await api('GET', '/admin/mail-status', admin)).data.live, true);
  console.log('✓ Brevo: istek doğru, anahtar maskeli, hata kaydediliyor; ortam değişkeni öncelikli');
} catch (e) { console.error('MAIL TESTİ BAŞARISIZ:', e); code = 1; }
globalThis.fetch = realFetch; server?.close(); smtp.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(code);
