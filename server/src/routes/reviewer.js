import { Router } from 'express';
import { all, get, run, tx } from '../db/index.js';
import { requireRole } from '../middleware/auth.js';
import { transition, httpError } from '../services/stateMachine.js';
import { mailEditors, sendTemplateMail } from '../services/mailService.js';
import { afterDecline, autoReassign } from '../services/assignments.js';
import { neutralName, sendUpload, upload } from '../services/files.js';
import { h, need } from './util.js';

const r = Router();
r.use(requireRole('reviewer'));

// Hakem, atandığı turdaki sürümü görür.
const mine = (id, uid) => get(`SELECT ra.*, ra.file_name AS review_file, v.title, v.abstract, v.keywords, a.status AS article_status, a.version AS article_version,
    v.body_text, v.file_name, v.file_path, a.editor_id
  FROM review_assignments ra JOIN articles a ON a.id=ra.article_id
  JOIN article_versions v ON v.article_id=a.id AND v.version=(
    SELECT MIN(version) FROM article_versions WHERE article_id=a.id AND version>=ra.round)
  WHERE ra.id=? AND ra.reviewer_id=?`, id, uid);

const canRead = (a) => a.status === 'accepted' || a.status === 'completed';
// Editör karar verdiyse veya yeni tura geçildiyse değerlendirme kapanır.
const isOpen = (a) => a.round === a.article_version && ['reviewer_assigned', 'under_review'].includes(a.article_status);
const CLOSED = 'Bu makale için değerlendirme süreci kapandı';

r.get('/assignments', h((req, res) => {
  res.json(all(`SELECT ra.id,ra.status,ra.invited_at,ra.due_date,ra.recommendation,ra.score,ra.round,
      a.id AS article_id,a.title,a.keywords,a.status AS article_status
    FROM review_assignments ra JOIN articles a ON a.id=ra.article_id
    WHERE ra.reviewer_id=? ORDER BY ra.id DESC`, req.user.id));
}));

// Çift kör: yazar kimliği hakeme gösterilmez. Metin yalnızca davet kabul edilince açılır.
r.get('/assignments/:id', h((req, res) => {
  const a = mine(Number(req.params.id), req.user.id);
  if (!a) throw httpError(404, 'Atama bulunamadı');
  const open = canRead(a);
  res.json({
    id: a.id, status: a.status, due_date: a.due_date, round: a.round, article_id: a.article_id,
    title: a.title, abstract: a.abstract, keywords: a.keywords,
    body_text: open ? a.body_text : null, file_name: open ? neutralName(a.article_id, a.round, a.file_name) : null,
    closed: !isOpen(a),
    score: a.score, recommendation: a.recommendation,
    review_file: a.review_file,
    comments_to_author: a.comments_to_author, comments_to_editor: a.comments_to_editor,
  });
}));

r.get('/assignments/:id/file', h((req, res) => {
  const a = mine(Number(req.params.id), req.user.id);
  if (!a) throw httpError(404, 'Atama bulunamadı');
  if (!canRead(a)) throw httpError(403, 'Dosya, daveti kabul ettikten sonra açılır');
  sendUpload(res, a.file_path, neutralName(a.article_id, a.round, a.file_name));
}));

r.post('/assignments/:id/respond', h((req, res) => {
  const { accept } = req.body;
  const a = mine(Number(req.params.id), req.user.id);
  if (!a) throw httpError(404, 'Atama bulunamadı');
  if (a.status !== 'invited') throw httpError(409, 'Bu davete zaten yanıt verildi');
  if (accept && !isOpen(a)) throw httpError(409, CLOSED);
  tx(() => {
    run("UPDATE review_assignments SET status=?, responded_at=datetime('now') WHERE id=?", accept ? 'accepted' : 'declined', a.id);
    const art = get('SELECT * FROM articles WHERE id=?', a.article_id);
    if (accept && art.status === 'reviewer_assigned') {
      transition(art.id, 'under_review', req.user.id, 'Hakem daveti kabul etti; değerlendirme başladı');
    }
    if (accept && art.status === 'under_review') {
      run('INSERT INTO article_events(article_id,from_status,to_status,actor_id,note) VALUES (?,?,?,?,?)', art.id, art.status, art.status, req.user.id, 'Bir hakem daha daveti kabul etti');
    }
    if (!accept) afterDecline(art.id, a.round, req.user.id);
  });
  const art = get('SELECT * FROM articles WHERE id=?', a.article_id);
  if (isOpen(a)) {
    mailEditors(art, accept ? 'invitation_accepted_editor' : 'invitation_declined_editor', { reviewer_name: req.user.full_name });
    if (!accept) autoReassign(art.id);
  }
  res.json({ ok: true });
}));

r.post('/assignments/:id/review', upload.single('file'), h((req, res) => {
  need(req.body, ['score', 'recommendation', 'comments_to_author']);
  const score = Number(req.body.score);
  if (!(score >= 1 && score <= 10)) throw httpError(400, 'Puan 1-10 arasında olmalı');
  if (!['accept', 'minor_revision', 'major_revision', 'reject'].includes(req.body.recommendation)) throw httpError(400, 'Geçersiz öneri');
  const a = mine(Number(req.params.id), req.user.id);
  if (!a) throw httpError(404, 'Atama bulunamadı');
  if (a.status !== 'accepted') throw httpError(409, 'Değerlendirme için önce daveti kabul etmelisiniz');
  if (!isOpen(a)) throw httpError(409, CLOSED);
  run(`UPDATE review_assignments SET status='completed', score=?, recommendation=?, comments_to_author=?, comments_to_editor=?, file_name=?, file_path=?, completed_at=datetime('now') WHERE id=?`,
    score, req.body.recommendation, req.body.comments_to_author, req.body.comments_to_editor || '', req.file?.originalname ?? null, req.file?.path ?? null, a.id);
  sendTemplateMail('review_thanks_reviewer', req.user.email, { name: req.user.full_name, article_title: a.title });
  const ed = a.editor_id ? get('SELECT email,full_name FROM users WHERE id=?', a.editor_id) : null;
  if (ed) sendTemplateMail('review_completed', ed.email, { name: ed.full_name, article_title: a.title });
  res.json({ ok: true });
}));

export default r;
