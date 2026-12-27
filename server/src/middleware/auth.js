import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { all, get, dbFile } from '../db/index.js';

// JWT_SECRET verilmemişse bu kuruluma özel rastgele bir anahtar üretilir ve veritabanının yanında saklanır.
function loadSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const file = `${dbFile}.secret`;
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(file, 'utf8').trim();
}
const SECRET = loadSecret();

export const signToken = (user) => jwt.sign({ id: user.id }, SECRET, { expiresIn: '12h' });

export function loadUser(req, _res, next) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) {
    try {
      const { id } = jwt.verify(h.slice(7), SECRET);
      const u = get('SELECT id,email,full_name,affiliation,orcid,expertise,bio,active FROM users WHERE id = ?', id);
      if (u && u.active) {
        u.roles = all('SELECT role FROM user_roles WHERE user_id = ?', id).map(r => r.role);
        req.user = u;
      }
    } catch { /* geçersiz token: anonim */ }
  }
  next();
}

export const requireAuth = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: 'Giriş gerekli' });

// Admin her role erişebilir.
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Giriş gerekli' });
  if (req.user.roles.includes('admin') || roles.some(r => req.user.roles.includes(r))) return next();
  res.status(403).json({ error: 'Bu işlem için yetkiniz yok' });
};

export const isEditorLike = (u) => u.roles.includes('editor') || u.roles.includes('admin');
