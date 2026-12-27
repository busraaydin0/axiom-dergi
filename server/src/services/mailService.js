// Mail servisi: gerçek SMTP'ye bağlanmaz. mail_outbox tablosuna yazar (simülasyon).
// settings.mail_mode = 'simulate' (varsayılan). Gerçek SMTP için bu fonksiyon tek değişim noktasıdır.
import { get, run, getSetting } from '../db/index.js';

function render(tpl, vars) {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => (vars[k] ?? ''));
}

export function sendTemplateMail(key, toEmail, vars = {}) {
  const t = get('SELECT * FROM mail_templates WHERE key = ?', key);
  if (!t || !toEmail) return null;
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
