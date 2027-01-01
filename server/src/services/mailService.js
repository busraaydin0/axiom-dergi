// Mail servisi: gerçek SMTP'ye bağlanmaz. mail_outbox tablosuna yazar (simülasyon).
// settings.mail_mode = 'simulate' (varsayılan). Gerçek SMTP için bu fonksiyon tek değişim noktasıdır.
import { all, get, run, getSetting } from '../db/index.js';

function render(tpl, vars) {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => (vars[k] ?? ''));
}

// send: true = her durumda gönder, false = gönderme, boş = şablonun otomatik ayarına uy.
export function sendTemplateMail(key, toEmail, vars = {}, send = undefined) {
  const t = get('SELECT * FROM mail_templates WHERE key = ?', key);
  if (!t || !toEmail || !(send ?? !!t.auto)) return null;
  const full = { journal_name: getSetting('journal_name', 'Axiom'), ...vars };
  const subject = render(t.subject, full);
  const body = render(t.body, full);
  // Gerçek gönderim yok: yalnızca simülasyon kaydı.
  const r = run(
    'INSERT INTO mail_outbox(to_email, subject, body, template_key, status) VALUES (?,?,?,?,?)',
    toEmail, subject, body, key, getSetting('mail_mode', 'simulate') === 'simulate' ? 'simulated' : 'queued'
  );
  return Number(r.lastInsertRowid);
}

export const panelUrl = (p) => `${getSetting('site_url').replace(/\/+$/, '')}/panel${p}`;

// Makalenin editörüne; henüz editörü yoksa (veya pasifse) yazar dışındaki tüm editörlere.
export function mailEditors(article, key, vars = {}) {
  const active = (sql, ...p) => all(`SELECT DISTINCT u.email,u.full_name FROM users u JOIN user_roles ur ON ur.user_id=u.id AND ur.role='editor' WHERE u.active=1 AND ${sql}`, ...p);
  let to = article.editor_id ? active('u.id=?', article.editor_id) : [];
  if (!to.length) to = active('u.id<>?', article.author_id);
  for (const e of to) sendTemplateMail(key, e.email, { name: e.full_name, article_title: article.title, login_url: panelUrl(`/editor/${article.id}`), ...vars });
}
