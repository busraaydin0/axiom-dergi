import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { get, run, all } from '../db/index.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { h, need } from './util.js';

const r = Router();

const publicUser = (id) => {
  const u = get('SELECT id,email,full_name,affiliation,orcid,expertise,bio,reviewer_requested FROM users WHERE id = ?', id);
  u.roles = all('SELECT role FROM user_roles WHERE user_id = ?', id).map(x => x.role);
  return u;
};

r.post('/register', h((req, res) => {
  need(req.body, ['email', 'password', 'full_name']);
  const { email, password, full_name, affiliation = '', orcid = '' } = req.body;
  if (password.length < 6) return res.status(400).json({ error: 'Şifre en az 6 karakter olmalı' });
  if (get('SELECT id FROM users WHERE email = ?', email.toLowerCase())) return res.status(409).json({ error: 'Bu e-posta zaten kayıtlı' });
  const info = run('INSERT INTO users(email,password_hash,full_name,affiliation,orcid) VALUES (?,?,?,?,?)',
    email.toLowerCase(), bcrypt.hashSync(password, 8), full_name, affiliation, orcid);
  const id = Number(info.lastInsertRowid);
  run("INSERT INTO user_roles(user_id, role) VALUES (?, 'author')", id);
  res.status(201).json({ token: signToken({ id }), user: publicUser(id) });
}));

// Şifre denemelerini sınırla: 15 dakikada hesap+IP başına 10, IP başına 50 hatalı giriş.
const WINDOW = 15 * 60 * 1000;
const fails = new Map();
const recent = (key) => {
  const f = fails.get(key);
  if (f && Date.now() > f.until) { fails.delete(key); return 0; }
  return f?.n ?? 0;
};
const addFail = (key) => {
  if (fails.size > 10000) for (const k of fails.keys()) recent(k);
  fails.set(key, { n: recent(key) + 1, until: fails.get(key)?.until ?? Date.now() + WINDOW });
};

r.post('/login', h((req, res) => {
  need(req.body, ['email', 'password']);
  const email = String(req.body.email).toLowerCase();
  const ipKey = `ip:${req.ip}`, accKey = `${req.ip}|${email}`;
  if (recent(accKey) >= 10 || recent(ipKey) >= 50) {
    return res.status(429).json({ error: 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.' });
  }
  const u = get('SELECT * FROM users WHERE email = ?', email);
  if (!u || !u.active || !bcrypt.compareSync(String(req.body.password), u.password_hash)) {
    addFail(ipKey); addFail(accKey);
    return res.status(401).json({ error: 'E-posta veya şifre hatalı' });
  }
  fails.delete(accKey);
  res.json({ token: signToken(u), user: publicUser(u.id) });
}));

r.get('/me', requireAuth, h((req, res) => res.json(publicUser(req.user.id))));

r.put('/me', requireAuth, h((req, res) => {
  const { full_name, affiliation, orcid, expertise, bio, password } = req.body;
  need({ full_name }, ['full_name']);
  run('UPDATE users SET full_name=?, affiliation=?, orcid=?, expertise=?, bio=? WHERE id=?',
    full_name, affiliation ?? '', orcid ?? '', expertise ?? '', bio ?? '', req.user.id);
  if (password) {
    if (password.length < 6) return res.status(400).json({ error: 'Şifre en az 6 karakter olmalı' });
    run('UPDATE users SET password_hash=? WHERE id=?', bcrypt.hashSync(password, 8), req.user.id);
  }
  res.json(publicUser(req.user.id));
}));

// Hakemlik talebi: rol ancak admin onaylayınca eklenir.
r.post('/me/become-reviewer', requireAuth, h((req, res) => {
  if (!req.user.roles.includes('reviewer')) run('UPDATE users SET reviewer_requested=1 WHERE id=?', req.user.id);
  res.json(publicUser(req.user.id));
}));

export default r;
