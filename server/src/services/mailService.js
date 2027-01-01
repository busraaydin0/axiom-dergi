// Mail servisi: her mail mail_outbox tablosuna yazılır. Gerçek gönderim açıksa kuyruktakiler arka planda yollanır
// (mailTransport.js), değilse yalnızca kayıt olarak kalır (simülasyon).
// Durumlar: simulated | queued | sent | failed | skipped (örnek adres)
import { all, get, run, getSetting } from '../db/index.js';
import { deliver, isReserved, mailStatus } from './mailTransport.js';

const FOOTER = '\n\n---\nBu bilgilendirme maili otomatik gönderilmiştir, lütfen yanıtlamayın.';
export const MAX_TRIES = 3;

function render(tpl, vars) {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => (vars[k] ?? ''));
}

// send: true = her durumda gönder, false = gönderme, boş = şablonun otomatik ayarına uy.
export function sendTemplateMail(key, toEmail, vars = {}, send = undefined) {
  const t = get('SELECT * FROM mail_templates WHERE key = ?', key);
  if (!t || !toEmail || !(send ?? !!t.auto)) return null;
  const full = { journal_name: getSetting('journal_name', 'Axiom'), ...vars };
  const subject = render(t.subject, full);
  const body = render(t.body, full) + FOOTER;
  const live = mailStatus().ready;
  const r = run(
    'INSERT INTO mail_outbox(to_email, subject, body, template_key, status) VALUES (?,?,?,?,?)',
    toEmail, subject, body, key, !live ? 'simulated' : isReserved(toEmail) ? 'skipped' : 'queued'
  );
  // İstek (ve varsa işlem) bittikten sonra yollanır; geri alınan işlemin maili gitmez.
  if (live) setImmediate(() => { flushOutbox().catch(e => console.error('Mail kuyruğu:', e.message)); });
  return Number(r.lastInsertRowid);
}

// Kuyruktaki mailleri sırayla yollar. Geçici hatada kuyrukta kalır, MAX_TRIES denemeden sonra 'failed' olur.
let running = null, again = false;
export function flushOutbox() {
  if (running) { again = true; return running; }
  running = (async () => {
    do {
      again = false;
      if (!mailStatus().ready) return;
      for (const m of all("SELECT * FROM mail_outbox WHERE status='queued' ORDER BY id LIMIT 200")) {
        try {
          await deliver({ to: m.to_email, subject: m.subject, body: m.body });
          run("UPDATE mail_outbox SET status='sent', sent_at=datetime('now'), error=NULL, tries=tries+1 WHERE id=?", m.id);
        } catch (e) {
          run("UPDATE mail_outbox SET tries=tries+1, error=?, status=CASE WHEN tries+1>=? THEN 'failed' ELSE 'queued' END WHERE id=?", String(e.message).slice(0, 300), MAX_TRIES, m.id);
        }
      }
    } while (again);
  })().finally(() => { running = null; });
  return running;
}

export const panelUrl = (p) => `${getSetting('site_url').replace(/\/+$/, '')}/panel${p}`;

// Makalenin editörüne; henüz editörü yoksa (veya pasifse) yazar dışındaki tüm editörlere.
export function mailEditors(article, key, vars = {}) {
  const active = (sql, ...p) => all(`SELECT DISTINCT u.email,u.full_name FROM users u JOIN user_roles ur ON ur.user_id=u.id AND ur.role='editor' WHERE u.active=1 AND ${sql}`, ...p);
  let to = article.editor_id ? active('u.id=?', article.editor_id) : [];
  if (!to.length) to = active('u.id<>?', article.author_id);
  for (const e of to) sendTemplateMail(key, e.email, { name: e.full_name, article_title: article.title, login_url: panelUrl(`/editor/${article.id}`), ...vars });
}
