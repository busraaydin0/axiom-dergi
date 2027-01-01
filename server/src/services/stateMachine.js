// Makale durum makinesi: tek yetkili geçiş noktası.
// Gönderildi -> Editör İncelemesinde -> Hakem Atandı -> Değerlendirmede -> Revizyon / Kabul / Red -> Yayında
import { get, run, tx } from '../db/index.js';

export const STATUS_LABELS = {
  submitted: 'Gönderildi',
  editor_review: 'Editör İncelemesinde',
  reviewer_assigned: 'Hakem Atandı',
  under_review: 'Değerlendirmede',
  revision: 'Revizyon İstendi',
  accepted: 'Kabul Edildi',
  rejected: 'Reddedildi',
  published: 'Yayında',
};

export const TRANSITIONS = {
  submitted: ['editor_review', 'rejected'],
  editor_review: ['reviewer_assigned', 'rejected', 'revision', 'accepted'],
  reviewer_assigned: ['under_review', 'editor_review', 'rejected'],
  under_review: ['revision', 'accepted', 'rejected', 'editor_review'],
  revision: ['submitted'],            // yazar revizyonu yükleyince tekrar başa döner
  accepted: ['published'],
  rejected: [],
  published: [],
};

export function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}

export function transition(articleId, to, actorId, note = '', extra = {}, internalNote = '') {
  return tx(() => {
    const a = get('SELECT * FROM articles WHERE id = ?', articleId);
    if (!a) throw httpError(404, 'Makale bulunamadı');
    if (!canTransition(a.status, to)) {
      throw httpError(409, `Geçersiz durum geçişi: ${STATUS_LABELS[a.status]} → ${STATUS_LABELS[to]}`);
    }
    const sets = ['status = ?', "updated_at = datetime('now')"];
    const vals = [to];
    for (const [k, v] of Object.entries(extra)) {
      sets.push(`${k} = ?`);
      vals.push(v);
    }
    run(`UPDATE articles SET ${sets.join(', ')} WHERE id = ?`, ...vals, articleId);
    run(
      'INSERT INTO article_events(article_id, from_status, to_status, actor_id, note, internal_note) VALUES (?,?,?,?,?,?)',
      articleId, a.status, to, actorId ?? null, note, internalNote
    );
    return get('SELECT * FROM articles WHERE id = ?', articleId);
  });
}

export function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}
