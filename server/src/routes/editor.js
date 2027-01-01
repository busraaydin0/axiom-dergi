import { Router } from 'express';
import { all, get, run, getSetting } from '../db/index.js';
import { requireRole } from '../middleware/auth.js';
import { transition, canTransition, httpError } from '../services/stateMachine.js';
import { panelUrl, sendTemplateMail } from '../services/mailService.js';
import { inviteReviewers, suggestReviewers } from '../services/assignments.js';
import { registerDoi } from '../services/crossrefService.js';
import { archiveArticle } from '../services/zenodoService.js';
import { sendUpload } from '../services/files.js';
import { h, need, RESPONSE_COUNTS } from './util.js';

const r = Router();
r.use(requireRole('editor'));

const getArticle = (id) => {
  const a = get(`SELECT a.*, c.name AS category, u.full_name AS author_name, u.email AS author_email, u.affiliation AS author_affiliation
    FROM articles a LEFT JOIN categories c ON c.id=a.category_id JOIN users u ON u.id=a.author_id WHERE a.id=?`, id);
  if (!a) throw httpError(404, 'Makale bulunamadı');
  return a;
};

// Çıkar çatışması: editör (admin dahil) kendi makalesinin editoryal sürecini göremez ve yönetemez.
const blockOwn = (articleId, user) => {
  if (get('SELECT 1 FROM articles WHERE id=? AND author_id=?', articleId, user.id)) {
    throw httpError(403, 'Kendi makalenizin editoryal sürecini yönetemezsiniz; başka bir editör ilgilenmelidir');
  }
};
r.use('/articles/:id', h((req, _res, next) => { blockOwn(Number(req.params.id), req.user); next(); }));

r.get('/articles', h((req, res) => {
  const { status } = req.query;
  let sql = `SELECT a.id,a.title,a.status,a.version,a.submitted_at,a.updated_at,a.editor_id,c.name AS category,u.full_name AS author_name,
      (SELECT COUNT(*) FROM review_assignments ra WHERE ra.article_id=a.id AND ra.status='completed') AS reviews_done,
      (SELECT COUNT(*) FROM review_assignments ra WHERE ra.article_id=a.id AND ra.status IN ('invited','accepted','completed')) AS reviews_total,
      ${RESPONSE_COUNTS}
    FROM articles a LEFT JOIN categories c ON c.id=a.category_id JOIN users u ON u.id=a.author_id
    WHERE a.author_id<>?`;
  const p = [req.user.id];
  if (status) { sql += ' AND a.status=?'; p.push(status); }
  res.json(all(sql + ' ORDER BY a.updated_at DESC, a.id DESC', ...p));
}));

// Bu turdaki ret sayısı; aynı ret için yazara ikinci kez bildirim gitmesin diye kayıt metninde kullanılır.
const declineCount = (a) => get("SELECT COUNT(*) c FROM review_assignments WHERE article_id=? AND round=? AND status='declined' AND expired_at IS NULL", a.id, a.version).c;
const declineKey = (a, n) => `Hakem reddi yazara bildirildi (tur ${a.version}, ${n} ret)`;
const declineNotified = (a, n) => n > 0 && !!get('SELECT 1 FROM article_events WHERE article_id=? AND internal_note=?', a.id, declineKey(a, n));

r.get('/articles/:id', h((req, res) => {
  const a = getArticle(Number(req.params.id));
  const assignments = all(`SELECT ra.*, u.full_name AS reviewer_name, u.email AS reviewer_email FROM review_assignments ra
    JOIN users u ON u.id=ra.reviewer_id WHERE ra.article_id=? ORDER BY ra.id`, a.id);
  const events = all(`SELECT e.*, u.full_name AS actor_name FROM article_events e LEFT JOIN users u ON u.id=e.actor_id WHERE e.article_id=? ORDER BY e.id`, a.id);
  const versions = all('SELECT version,file_name,created_at FROM article_versions WHERE article_id=? ORDER BY version DESC', a.id);
  const { file_path, ...rest } = a;
  res.json({ ...rest, has_file: !!file_path, decline_notified: declineNotified(a, declineCount(a)), assignments, events, versions });
}));

r.get('/articles/:id/file', h((req, res) => {
  const a = getArticle(Number(req.params.id));
  sendUpload(res, a.file_path, a.file_name);
}));
r.get('/articles/:id/versions/:version/file', h((req, res) => {
  const v = get('SELECT file_name,file_path FROM article_versions WHERE article_id=? AND version=?', Number(req.params.id), Number(req.params.version));
  sendUpload(res, v?.file_path, v?.file_name);
}));

r.post('/articles/:id/start-review', h((req, res) => {
  const a = getArticle(Number(req.params.id));
  const updated = transition(a.id, 'editor_review', req.user.id, req.body.note || 'Editör incelemesine alındı', { editor_id: req.user.id });
  sendTemplateMail('review_started_author', a.author_email, { name: a.author_name, article_title: a.title }, req.body.notify_author);
  res.json(updated);
}));

// Uygun hakem listesi (uzmanlık eşleşmesiyle sıralı); makalenin yazarı hariç
r.get('/reviewers', h((req, res) => {
  if (req.query.article_id) blockOwn(Number(req.query.article_id), req.user);
  res.json(suggestReviewers(req.query.article_id ? getArticle(Number(req.query.article_id)) : null));
}));

// Editör ekranının ihtiyaç duyduğu ayarlar: hazır red gerekçeleri, otomatik mailler, elle gönderilecek şablonlar
r.get('/options', h((_req, res) => {
  const reject_reasons = getSetting('reject_reasons').split('\n').map(x => x.trim()).filter(Boolean).map(line => {
    const k = line.indexOf(':');
    return k > 0 ? { label: line.slice(0, k).trim(), text: line.slice(k + 1).trim() || line.slice(0, k).trim() } : { label: line, text: line };
  });
  const t = all('SELECT key,name,auto,custom FROM mail_templates ORDER BY name');
  res.json({
    reject_reasons, auto: Object.fromEntries(t.map(x => [x.key, !!x.auto])),
    templates: t.filter(x => x.custom).map(({ key, name }) => ({ key, name })),
    remind_days: getSetting('invite_remind_days'), expire_days: getSetting('invite_expire_days'),
  });
}));

// Davet: reviewer_ids ile aynı anda birden fazla hakem
r.post('/articles/:id/assign', h((req, res) => {
  const ids = Array.isArray(req.body.reviewer_ids) ? req.body.reviewer_ids : [req.body.reviewer_id].filter(Boolean);
  const a = getArticle(Number(req.params.id));
  const count = inviteReviewers(a.id, ids, { dueDate: req.body.due_date, actorId: req.user.id, notifyAuthor: req.body.notify_author });
  res.status(201).json({ ok: true, count });
}));

r.get('/articles/:id/assignments/:aid/file', h((req, res) => {
  const x = get('SELECT * FROM review_assignments WHERE id=? AND article_id=?', Number(req.params.aid), Number(req.params.id));
  sendUpload(res, x?.file_path, x?.file_name);
}));

// Yöneticinin eklediği şablonla yazara veya bu makalenin bir hakemine elle mail
r.post('/articles/:id/mail', h((req, res) => {
  need(req.body, ['template_key', 'to']);
  const a = getArticle(Number(req.params.id));
  if (!get('SELECT 1 FROM mail_templates WHERE key=? AND custom=1', req.body.template_key)) throw httpError(400, 'Şablon bulunamadı');
  const to = req.body.to === 'author' ? { email: a.author_email, full_name: a.author_name, path: `/yazar/${a.id}` }
    : get("SELECT u.email,u.full_name,'/hakem/' || ra.id AS path, ra.due_date FROM review_assignments ra JOIN users u ON u.id=ra.reviewer_id WHERE ra.article_id=? AND ra.id=?", a.id, Number(req.body.to));
  if (!to) throw httpError(400, 'Alıcı bulunamadı');
  sendTemplateMail(req.body.template_key, to.email, { name: to.full_name, article_title: a.title, due_date: to.due_date, doi: a.doi, login_url: panelUrl(to.path) }, true);
  res.status(201).json({ ok: true });
}));

// Hakem reddini yazara bildir: hakem adı verilmez.
r.post('/articles/:id/notify-decline', h((req, res) => {
  const a = getArticle(Number(req.params.id));
  const n = declineCount(a);
  if (a.status !== 'editor_review' || n === 0) throw httpError(409, 'Bildirilecek bir hakem reddi yok');
  if (declineNotified(a, n)) throw httpError(409, 'Bu ret yazara zaten bildirildi');
  run('INSERT INTO article_events(article_id,from_status,to_status,actor_id,note,internal_note) VALUES (?,?,?,?,?,?)', a.id, a.status, a.status, req.user.id,
    `Editör bildirimi: ${n} hakem daveti reddetti. Makaleniz editör incelemesinde.`, declineKey(a, n));
  sendTemplateMail('reviewer_declined_author', a.author_email, { name: a.author_name, article_title: a.title, count: n });
  res.status(201).json({ ok: true });
}));

// Karar: accept | reject | revision
r.post('/articles/:id/decision', h((req, res) => {
  need(req.body, ['decision']);
  const map = { accept: ['accepted', 'decision_accept'], reject: ['rejected', 'decision_reject'], revision: ['revision', 'decision_revision'] };
  const m = map[req.body.decision];
  if (!m) throw httpError(400, 'Geçersiz karar');
  const a = getArticle(Number(req.params.id));
  const note = req.body.note || '';
  if (m[0] !== 'accepted' && !note.trim()) throw httpError(400, 'Red/revizyon kararında yazara not girilmelidir');
  if (m[0] === 'accepted' && canTransition(a.status, 'accepted')
    && !get("SELECT 1 FROM review_assignments WHERE article_id=? AND status='completed'", a.id)) {
    throw httpError(409, 'Kabul için en az bir tamamlanmış hakem değerlendirmesi gerekir');
  }
  const updated = transition(a.id, m[0], req.user.id, note, { decision_note: note, editor_id: a.editor_id ?? req.user.id });
  sendTemplateMail(m[1], a.author_email, { name: a.author_name, article_title: a.title, note }, req.body.notify_author);
  res.json(updated);
}));

// Yayınlama: kabul edilen makaleyi sayıya dahil et + DOI (Crossref sim.) + Zenodo (sim.)
r.post('/articles/:id/publish', h((req, res) => {
  need(req.body, ['issue_id']);
  const a = getArticle(Number(req.params.id));
  if (a.status !== 'accepted') throw httpError(409, 'Yalnızca kabul edilen makaleler yayımlanabilir');
  const issue = get('SELECT * FROM issues WHERE id=?', Number(req.body.issue_id));
  if (!issue) throw httpError(400, 'Sayı bulunamadı');
  const author = get('SELECT * FROM users WHERE id=?', a.author_id);
  const cr = registerDoi(a, author, issue);
  const zn = archiveArticle({ ...a, doi: cr.doi }, author);
  const pages = req.body.pages || a.pages || '';
  const updated = transition(a.id, 'published', req.user.id, `${issue.volume}/${issue.number} sayısında yayımlandı`, {
    issue_id: issue.id, doi: cr.doi, zenodo_id: zn.id, zenodo_url: zn.url, pages, published_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
  });
  sendTemplateMail('article_published', a.author_email, { name: a.author_name, article_title: a.title, doi: cr.doi }, req.body.notify_author);
  res.json(updated);
}));

// Sayılar
r.get('/issues', h((_req, res) => {
  res.json(all(`SELECT i.*, (SELECT COUNT(*) FROM articles a WHERE a.issue_id=i.id AND a.status='published') AS article_count FROM issues i
    ORDER BY i.year DESC, i.volume DESC, i.number DESC`));
}));
r.post('/issues', h((req, res) => {
  need(req.body, ['volume', 'number', 'year']);
  const { volume, number, year, title = '' } = req.body;
  if (get('SELECT id FROM issues WHERE volume=? AND number=?', volume, number)) throw httpError(409, 'Bu cilt/sayı zaten var');
  const info = run('INSERT INTO issues(volume,number,year,title) VALUES (?,?,?,?)', volume, number, year, title);
  res.status(201).json(get('SELECT * FROM issues WHERE id=?', Number(info.lastInsertRowid)));
}));
r.post('/issues/:id/publish', h((req, res) => {
  const i = get('SELECT * FROM issues WHERE id=?', Number(req.params.id));
  if (!i) throw httpError(404, 'Sayı bulunamadı');
  run("UPDATE issues SET status='published', published_at=datetime('now') WHERE id=?", i.id);
  res.json(get('SELECT * FROM issues WHERE id=?', i.id));
}));

export default r;
