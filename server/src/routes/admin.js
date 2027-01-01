import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { all, get, run, getSetting, setSetting } from '../db/index.js';
import { requireRole } from '../middleware/auth.js';
import { runReminders } from '../services/assignments.js';
import { flushOutbox } from '../services/mailService.js';
import { deliver, isEmail, isReserved, mailStatus } from '../services/mailTransport.js';
import { httpError } from '../services/stateMachine.js';
import { registerDoi } from '../services/crossrefService.js';
import { archiveArticle } from '../services/zenodoService.js';
import { h, need, SECRET_KEYS } from './util.js';

const r = Router();
r.use(requireRole('admin'));

// ---- Sayfalar / duyurular / künye ----
const menuOf = (b, old = {}) => [(b.in_menu ?? old.in_menu) ? 1 : 0, Math.trunc(Number(b.menu_order ?? old.menu_order)) || 0, String(b.menu_group ?? old.menu_group ?? '').trim()];
r.get('/pages', h((_req, res) => res.json(all('SELECT * FROM pages ORDER BY kind, id'))));
r.post('/pages', h((req, res) => {
  need(req.body, ['slug', 'title']);
  if (get('SELECT id FROM pages WHERE slug=?', req.body.slug)) throw httpError(409, 'Bu slug kullanımda');
  const kind = ['page', 'announcement', 'masthead'].includes(req.body.kind) ? req.body.kind : 'page';
  const info = run('INSERT INTO pages(slug,title,kind,content,published,in_menu,menu_order,menu_group) VALUES (?,?,?,?,?,?,?,?)',
    req.body.slug, req.body.title, kind, req.body.content || '', req.body.published === false ? 0 : 1, ...menuOf(req.body));
  res.status(201).json(get('SELECT * FROM pages WHERE id=?', Number(info.lastInsertRowid)));
}));
r.put('/pages/:id', h((req, res) => {
  need(req.body, ['title']);
  const old = get('SELECT * FROM pages WHERE id=?', Number(req.params.id));
  if (!old) throw httpError(404, 'Sayfa bulunamadı');
  run("UPDATE pages SET title=?, content=?, published=?, in_menu=?, menu_order=?, menu_group=?, updated_at=datetime('now') WHERE id=?",
    req.body.title, req.body.content || '', req.body.published === false ? 0 : 1, ...menuOf(req.body, old), old.id);
  res.json(get('SELECT * FROM pages WHERE id=?', Number(req.params.id)));
}));
r.delete('/pages/:id', h((req, res) => { run('DELETE FROM pages WHERE id=?', Number(req.params.id)); res.json({ ok: true }); }));

// ---- Kategoriler ----
r.post('/categories', h((req, res) => {
  need(req.body, ['name']);
  run('INSERT OR IGNORE INTO categories(name) VALUES (?)', req.body.name);
  res.status(201).json(all('SELECT * FROM categories ORDER BY name'));
}));

// ---- Mail şablonları ve giden kutusu ----
r.get('/mail-templates', h((_req, res) => res.json(all('SELECT * FROM mail_templates ORDER BY custom DESC, name'))));
r.put('/mail-templates/:key', h((req, res) => {
  need(req.body, ['subject', 'body']);
  const t = get('SELECT * FROM mail_templates WHERE key=?', req.params.key);
  if (!t) throw httpError(404, 'Şablon bulunamadı');
  run('UPDATE mail_templates SET name=?, subject=?, body=?, auto=? WHERE key=?',
    (t.custom && req.body.name?.trim()) || t.name, req.body.subject, req.body.body, (req.body.auto ?? t.auto) ? 1 : 0, t.key);
  res.json(get('SELECT * FROM mail_templates WHERE key=?', t.key));
}));
// Yeni şablon: bir adıma bağlı değildir, editör makale sayfasından elle gönderir.
r.post('/mail-templates', h((req, res) => {
  need(req.body, ['name', 'subject', 'body']);
  const key = `ozel_${crypto.randomBytes(5).toString('hex')}`;
  run('INSERT INTO mail_templates(key,name,subject,body,auto,custom) VALUES (?,?,?,?,0,1)', key, req.body.name.trim(), req.body.subject, req.body.body);
  res.status(201).json(get('SELECT * FROM mail_templates WHERE key=?', key));
}));
r.delete('/mail-templates/:key', h((req, res) => {
  if (!run('DELETE FROM mail_templates WHERE key=? AND custom=1', req.params.key).changes) throw httpError(400, 'Yalnızca sonradan eklenen şablonlar silinebilir');
  res.json({ ok: true });
}));
r.post('/run-reminders', h((_req, res) => res.json(runReminders())));
r.get('/mail-outbox', h((_req, res) => res.json(all('SELECT * FROM mail_outbox ORDER BY id DESC LIMIT 100'))));
r.get('/mail-status', h((_req, res) => res.json(mailStatus())));
// Deneme maili: gerçek gönderim kapalıyken de ayarları sınamak için hemen yollanır.
r.post('/mail-test', (req, res, next) => {
  const to = String(req.body?.to ?? '').trim();
  if (!isEmail(to) || isReserved(to)) return next(httpError(400, 'Kendi gerçek mail adresinizi yazın'));
  deliver({ to, subject: `[${getSetting('journal_name')}] Deneme maili`, body: 'Bu bir deneme mailidir. Bunu okuyorsanız mail ayarları doğru çalışıyor.' })
    .then(() => res.json({ ok: true }), e => next(httpError(502, `Mail gönderilemedi: ${e.message}`)));
});
r.post('/mail-outbox/:id/retry', h((req, res) => {
  if (!mailStatus().ready) throw httpError(400, 'Gerçek gönderim kapalı veya ayarlar eksik');
  if (!run("UPDATE mail_outbox SET status='queued', tries=0, error=NULL WHERE id=? AND status='failed'", Number(req.params.id)).changes) throw httpError(400, 'Yalnızca gönderilemeyen mailler yeniden denenir');
  flushOutbox().catch(e => console.error('Mail kuyruğu:', e.message));
  res.json({ ok: true });
}));

// ---- Kullanıcı / editör yönetimi ----
const withRoles = (u) => ({ ...u, roles: all('SELECT role FROM user_roles WHERE user_id=?', u.id).map(x => x.role) });
r.get('/users', h((req, res) => {
  const users = all('SELECT id,email,full_name,affiliation,active,reviewer_requested,created_at FROM users ORDER BY id').map(withRoles);
  res.json(req.query.role ? users.filter(u => u.roles.includes(req.query.role)) : users);
}));
// Editör ekle: e-posta mevcutsa role ekler, yoksa rastgele geçici şifreyle hesap açar.
// Geçici şifre yalnızca bu yanıtta, bir kez döner.
r.post('/editors', h((req, res) => {
  need(req.body, ['email', 'full_name']);
  const email = req.body.email.toLowerCase();
  let u = get('SELECT * FROM users WHERE email=?', email);
  let temp_password;
  if (!u) {
    temp_password = crypto.randomBytes(9).toString('base64url');
    const info = run('INSERT INTO users(email,password_hash,full_name,affiliation) VALUES (?,?,?,?)',
      email, bcrypt.hashSync(temp_password, 8), req.body.full_name, req.body.affiliation || '');
    u = get('SELECT * FROM users WHERE id=?', Number(info.lastInsertRowid));
  }
  run("INSERT OR IGNORE INTO user_roles(user_id, role) VALUES (?, 'editor')", u.id);
  res.status(201).json({ ...withRoles(get('SELECT id,email,full_name,affiliation,active,reviewer_requested,created_at FROM users WHERE id=?', u.id)), temp_password });
}));
r.put('/users/:id', h((req, res) => {
  const id = Number(req.params.id);
  const u = get('SELECT * FROM users WHERE id=?', id);
  if (!u) throw httpError(404, 'Kullanıcı bulunamadı');
  if (id === req.user.id && (req.body.active === false || (req.body.roles && !req.body.roles.includes('admin')))) {
    throw httpError(400, 'Kendi yönetici yetkinizi/durumunuzu kaldıramazsınız');
  }
  if (req.body.active !== undefined) run('UPDATE users SET active=? WHERE id=?', req.body.active ? 1 : 0, id);
  if (req.body.reviewer_requested === false) run('UPDATE users SET reviewer_requested=0 WHERE id=?', id);
  if (Array.isArray(req.body.roles)) {
    const valid = req.body.roles.filter(x => ['author', 'reviewer', 'editor', 'admin'].includes(x));
    run('DELETE FROM user_roles WHERE user_id=?', id);
    if (valid.includes('reviewer')) run('UPDATE users SET reviewer_requested=0 WHERE id=?', id);
    valid.forEach(x => run('INSERT INTO user_roles(user_id, role) VALUES (?,?)', id, x));
  }
  res.json(withRoles(get('SELECT id,email,full_name,affiliation,active,reviewer_requested,created_at FROM users WHERE id=?', id)));
}));

// ---- Sistem ayarları (gizli alanlar maskelenir) ----
r.get('/settings', h((_req, res) => {
  const out = {};
  all("SELECT key,value FROM settings WHERE key<>'menu_kuruldu' ORDER BY key").forEach(s => { out[s.key] = SECRET_KEYS.includes(s.key) && s.value ? '********' : s.value; });
  res.json(out);
}));
r.put('/settings', h((req, res) => {
  for (const k of ['invite_remind_days', 'invite_expire_days']) {
    const v = req.body?.[k];
    if (v !== undefined && !/^\d{1,3}$/.test(String(v).trim())) throw httpError(400, 'Hatırlatma süreleri 0-999 arası tam gün olmalı');
  }
  const from = req.body?.mail_from;
  if (from && !isEmail(String(from).trim())) throw httpError(400, 'Gönderen adres geçerli bir mail adresi olmalı');
  for (const [k, v] of Object.entries(req.body || {})) {
    if (SECRET_KEYS.includes(k) && v === '********') continue; // değişmedi
    setSetting(k, v);
  }
  res.json({ ok: true });
}));

// ---- Crossref / Zenodo entegrasyon ekranları ----
r.get('/integrations/articles', h((_req, res) => {
  res.json(all(`SELECT id,title,status,doi,zenodo_id,zenodo_url FROM articles WHERE status IN ('accepted','published') ORDER BY id DESC`));
}));
r.post('/integrations/crossref/:articleId', h((req, res) => {
  const a = get('SELECT * FROM articles WHERE id=?', Number(req.params.articleId));
  if (!a) throw httpError(404, 'Makale bulunamadı');
  const author = get('SELECT * FROM users WHERE id=?', a.author_id);
  const issue = a.issue_id ? get('SELECT * FROM issues WHERE id=?', a.issue_id) : get('SELECT * FROM issues WHERE id=?', a.target_issue_id);
  const out = registerDoi(a, author, issue);
  run('UPDATE articles SET doi=? WHERE id=?', out.doi, a.id);
  res.json(out);
}));
r.post('/integrations/zenodo/:articleId', h((req, res) => {
  const a = get('SELECT * FROM articles WHERE id=?', Number(req.params.articleId));
  if (!a) throw httpError(404, 'Makale bulunamadı');
  const out = archiveArticle(a, get('SELECT * FROM users WHERE id=?', a.author_id));
  run('UPDATE articles SET zenodo_id=?, zenodo_url=? WHERE id=?', out.id, out.url, a.id);
  res.json(out);
}));
r.get('/integrations/logs', h((req, res) => {
  const p = req.query.provider;
  res.json(p ? all('SELECT * FROM integration_logs WHERE provider=? ORDER BY id DESC LIMIT 50', p)
    : all('SELECT * FROM integration_logs ORDER BY id DESC LIMIT 50'));
}));

r.get('/stats', h((_req, res) => {
  res.json({
    users: get('SELECT COUNT(*) c FROM users').c,
    articles: get('SELECT COUNT(*) c FROM articles').c,
    byStatus: all('SELECT status, COUNT(*) c FROM articles GROUP BY status'),
    mail_mode: mailStatus().ready ? 'live' : 'simulate',
  });
}));

export default r;
