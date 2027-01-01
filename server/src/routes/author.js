import { Router } from 'express';
import { all, get, run, tx } from '../db/index.js';
import { requireRole } from '../middleware/auth.js';
import { transition, httpError } from '../services/stateMachine.js';
import { mailEditors, sendTemplateMail } from '../services/mailService.js';
import { reviewFileName, sendUpload, upload } from '../services/files.js';
import { h, need, RESPONSE_COUNTS } from './util.js';

// Makalenin güncel halini değişmez sürüm kaydı olarak saklar.
const saveVersion = (id) => run(`INSERT INTO article_versions(article_id,version,title,abstract,keywords,body_text,file_name,file_path)
  SELECT id,version,title,abstract,keywords,body_text,file_name,file_path FROM articles WHERE id=?`, id);
const forAuthor = (id) => { const { file_path, ...a } = get('SELECT * FROM articles WHERE id=?', id); return a; };

const r = Router();
r.use(requireRole('author'));

r.get('/articles', h((req, res) => {
  res.json(all(`SELECT a.id,a.title,a.status,a.version,a.submitted_at,a.updated_at,a.doi,c.name AS category,${RESPONSE_COUNTS}
    FROM articles a LEFT JOIN categories c ON c.id=a.category_id
    WHERE a.author_id=? ORDER BY a.updated_at DESC, a.id DESC`, req.user.id));
}));

r.post('/articles', upload.single('file'), h((req, res) => {
  need(req.body, ['title', 'abstract', 'keywords']);
  if (!req.file && !(req.body.body_text || '').trim()) throw httpError(400, 'Dosya yükleyin veya makale metnini girin');
  const id = tx(() => {
    const info = run(`INSERT INTO articles(title,abstract,keywords,category_id,target_issue_id,author_id,body_text,file_name,file_path)
      VALUES (?,?,?,?,?,?,?,?,?)`,
      req.body.title, req.body.abstract, req.body.keywords,
      req.body.category_id ? Number(req.body.category_id) : null,
      req.body.target_issue_id ? Number(req.body.target_issue_id) : null,
      req.user.id, req.body.body_text || '', req.file?.originalname ?? null, req.file?.path ?? null);
    const aid = Number(info.lastInsertRowid);
    run("INSERT INTO article_events(article_id,from_status,to_status,actor_id,note) VALUES (?,NULL,'submitted',?,'Makale gönderildi')", aid, req.user.id);
    saveVersion(aid);
    return aid;
  });
  sendTemplateMail('submission_received', req.user.email, { name: req.user.full_name, article_title: req.body.title });
  mailEditors(get('SELECT * FROM articles WHERE id=?', id), 'editor_new_submission');
  res.status(201).json(forAuthor(id));
}));

r.get('/articles/:id', h((req, res) => {
  const a = get(`SELECT a.*, c.name AS category FROM articles a LEFT JOIN categories c ON c.id=a.category_id WHERE a.id=? AND a.author_id=?`,
    Number(req.params.id), req.user.id);
  if (!a) throw httpError(404, 'Makale bulunamadı');
  delete a.file_path;
  // Çift kör: hakem kimliği ve editöre özel notlar yazara gösterilmez.
  const rows = all(`SELECT id, reviewer_id, status, responded_at, expired_at, file_name, round, recommendation, score, comments_to_author, completed_at
    FROM review_assignments WHERE article_id=? ORDER BY id`, a.id);
  const order = [...new Set(rows.map(x => x.reviewer_id))]; // aynı hakem her turda aynı numarayı alır
  const named = rows.map(({ reviewer_id, ...x }) => ({ ...x, label: `Hakem ${order.indexOf(reviewer_id) + 1}` }));
  const invitations = named.map(({ label, round, status, responded_at, expired_at }) => ({ label, round, status, responded_at, expired: !!expired_at }));
  const reviews = named.filter(x => x.status === 'completed')
    .map(({ id, file_name, label, round, recommendation, score, comments_to_author, completed_at }) => ({ id, file_name: reviewFileName({ id, file_name }), label, round, recommendation, score, comments_to_author, completed_at }));
  const events = all(`SELECT e.from_status,e.to_status,e.note,e.created_at FROM article_events e WHERE e.article_id=? ORDER BY e.id`, a.id);
  const versions = all('SELECT version,file_name,created_at FROM article_versions WHERE article_id=? ORDER BY version DESC', a.id);
  res.json({ ...a, invitations, reviews, events, versions });
}));

r.get('/articles/:id/versions/:version/file', h((req, res) => {
  const v = get(`SELECT v.file_name, v.file_path FROM article_versions v JOIN articles a ON a.id=v.article_id
    WHERE a.id=? AND a.author_id=? AND v.version=?`, Number(req.params.id), req.user.id, Number(req.params.version));
  sendUpload(res, v?.file_path, v?.file_name);
}));

r.get('/articles/:id/reviews/:reviewId/file', h((req, res) => {
  const x = get(`SELECT ra.* FROM review_assignments ra JOIN articles a ON a.id=ra.article_id
    WHERE a.id=? AND a.author_id=? AND ra.id=? AND ra.status='completed'`, Number(req.params.id), req.user.id, Number(req.params.reviewId));
  sendUpload(res, x?.file_path, x && reviewFileName(x));
}));

// Revizyon yükleme: yalnızca 'revision' durumunda; makale tekrar 'submitted' olur.
r.post('/articles/:id/revise', upload.single('file'), h((req, res) => {
  const a = get('SELECT * FROM articles WHERE id=? AND author_id=?', Number(req.params.id), req.user.id);
  if (!a) throw httpError(404, 'Makale bulunamadı');
  if (a.status !== 'revision') throw httpError(409, 'Yalnızca revizyon istenen makaleler güncellenebilir');
  const t = req.body.title || a.title, ab = req.body.abstract || a.abstract, kw = req.body.keywords || a.keywords;
  tx(() => {
    run(`UPDATE articles SET title=?, abstract=?, keywords=?, body_text=COALESCE(NULLIF(?,''), body_text),
      file_name=COALESCE(?, file_name), file_path=COALESCE(?, file_path), version=version+1 WHERE id=?`,
      t, ab, kw, req.body.body_text || '', req.file?.originalname ?? null, req.file?.path ?? null, a.id);
    saveVersion(a.id);
    transition(a.id, 'submitted', req.user.id, req.body.response_note || 'Revize edilmiş sürüm yüklendi');
  });
  sendTemplateMail('revision_received_author', req.user.email, { name: req.user.full_name, article_title: t });
  mailEditors({ ...a, title: t }, 'revision_received_editor');
  res.json(forAuthor(a.id));
}));

export default r;
