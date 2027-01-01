// Hakem davetleri: öneri, davet, ret ve yanıtsız davetlerin takibi.
import { all, get, run, tx, getSetting } from '../db/index.js';
import { httpError, transition } from './stateMachine.js';
import { mailEditors, panelUrl, sendTemplateMail } from './mailService.js';

const logEvent = (a, actorId, note, internal = '') =>
  run('INSERT INTO article_events(article_id,from_status,to_status,actor_id,note,internal_note) VALUES (?,?,?,?,?,?)', a.id, a.status, a.status, actorId ?? null, note, internal);

// Uzmanlık eşleşmesine, sonra açık iş yüküne göre sıralı hakemler; makalenin yazarı hariç.
export function suggestReviewers(art) {
  const words = art ? (art.keywords + ',' + (art.category || '')).toLowerCase().split(/[,\s]+/).filter(w => w.length > 3) : [];
  return all(`SELECT u.id,u.full_name,u.affiliation,u.expertise,
      (SELECT COUNT(*) FROM review_assignments ra WHERE ra.reviewer_id=u.id AND ra.status IN ('invited','accepted')) AS open_load
    FROM users u JOIN user_roles ur ON ur.user_id=u.id AND ur.role='reviewer' WHERE u.active=1`)
    .filter(u => !art || u.id !== art.author_id)
    .map(u => ({ ...u, match: words.filter(w => u.expertise.toLowerCase().includes(w)).length }))
    .sort((a, b) => b.match - a.match || a.open_load - b.open_load);
}

// Bir veya birden fazla hakemi davet eder: biri geçersizse hiçbiri gönderilmez.
export function inviteReviewers(articleId, reviewerIds, { dueDate, actorId = null, notifyAuthor, auto = false } = {}) {
  const ids = [...new Set(reviewerIds.map(Number))];
  if (!ids.length) throw httpError(400, 'En az bir hakem seçin');
  const due = dueDate || new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10);
  const article = get('SELECT * FROM articles WHERE id=?', articleId);
  const sent = tx(() => ids.map(rid => {
    const a = get('SELECT * FROM articles WHERE id=?', articleId); // ilk davet durumu değiştirir
    if (rid === a.author_id) throw httpError(400, 'Yazar kendi makalesine hakem atanamaz');
    const rev = get("SELECT u.* FROM users u JOIN user_roles ur ON ur.user_id=u.id AND ur.role='reviewer' WHERE u.id=? AND u.active=1", rid);
    if (!rev) throw httpError(400, 'Geçerli bir hakem seçin');
    if (!['editor_review', 'reviewer_assigned', 'under_review'].includes(a.status)) throw httpError(409, 'Bu durumda hakem atanamaz');
    if (get('SELECT 1 FROM review_assignments WHERE article_id=? AND reviewer_id=? AND round=?', a.id, rid, a.version)) {
      throw httpError(409, `${rev.full_name} bu turda zaten atanmış`);
    }
    const asg = Number(run('INSERT INTO review_assignments(article_id,reviewer_id,round,due_date) VALUES (?,?,?,?)', a.id, rid, a.version, due).lastInsertRowid);
    const prefix = auto ? 'Otomatik davet: ' : '';
    if (a.status === 'editor_review') {
      transition(a.id, 'reviewer_assigned', actorId, 'Hakem atandı', actorId ? { editor_id: a.editor_id ?? actorId } : {}, `${prefix}Hakem atandı: ${rev.full_name}`);
    } else logEvent(a, actorId, 'Ek hakem atandı', `${prefix}Ek hakem atandı: ${rev.full_name}`);
    return { rev, asg };
  }));
  for (const { rev, asg } of sent) {
    sendTemplateMail('reviewer_invitation', rev.email, {
      name: rev.full_name, article_title: article.title, abstract: article.abstract, due_date: due, login_url: panelUrl(`/hakem/${asg}`),
    });
  }
  const author = get('SELECT email,full_name FROM users WHERE id=?', article.author_id);
  sendTemplateMail('sent_to_reviewers_author', author.email, { name: author.full_name, article_title: article.title }, notifyAuthor);
  return sent.length;
}

// Ret veya süre dolması sonrası: bekleyen davet kalmadıysa makale editöre döner; ayar açıksa sıradaki uygun hakem davet edilir.
export function afterDecline(articleId, round, actorId, expired = false) {
  const art = get('SELECT * FROM articles WHERE id=?', articleId);
  if (art.version !== round || !['reviewer_assigned', 'under_review'].includes(art.status)) return;
  const what = expired ? 'Bir hakem davete süresinde yanıt vermedi' : 'Bir hakem daveti reddetti';
  if (art.status === 'under_review') logEvent(art, actorId, `${what}; süreç diğer hakemle devam ediyor`);
  else {
    const active = get("SELECT COUNT(*) c FROM review_assignments WHERE article_id=? AND round=? AND status IN ('invited','accepted')", art.id, round).c;
    if (active === 0) transition(art.id, 'editor_review', actorId, expired ? 'Hakem davete süresinde yanıt vermedi; yeni hakem gerekli' : 'Hakem daveti reddedildi; yeni hakem gerekli');
    else logEvent(art, actorId, `${what}; diğer hakemin yanıtı bekleniyor`);
  }
}

export function autoReassign(articleId) {
  if (getSetting('auto_reassign') !== 'açık') return;
  const art = get('SELECT a.*, c.name AS category FROM articles a LEFT JOIN categories c ON c.id=a.category_id WHERE a.id=?', articleId);
  if (!['editor_review', 'reviewer_assigned', 'under_review'].includes(art.status)) return;
  const used = all('SELECT reviewer_id FROM review_assignments WHERE article_id=? AND round=?', art.id, art.version).map(x => x.reviewer_id);
  const next = suggestReviewers(art).find(u => u.match > 0 && u.id !== art.editor_id && !used.includes(u.id));
  if (next) inviteReviewers(art.id, [next.id], { auto: true, notifyAuthor: false });
}

const days = (key) => { const n = Number(getSetting(key, '7')); return Number.isFinite(n) && n >= 0 ? n : 7; };

// Yanıtsız davetler: önce hatırlatma maili, ikinci süre de dolarsa davet kapanır ve editör uyarılır.
export function runReminders() {
  const remind = days('invite_remind_days'), expire = days('invite_expire_days');
  const open = (where, n) => all(`SELECT ra.*, u.full_name, u.email FROM review_assignments ra
    JOIN articles a ON a.id=ra.article_id AND a.version=ra.round AND a.status IN ('reviewer_assigned','under_review')
    JOIN users u ON u.id=ra.reviewer_id WHERE ra.status='invited' AND ${where} <= datetime('now', ?) ORDER BY ra.id`, `-${n} days`);
  const expired = open('ra.reminded_at', expire); // null karşılaştırması eşleşmez
  const toRemind = open('ra.reminded_at IS NULL AND ra.invited_at', remind);
  for (const x of expired) {
    tx(() => {
      run("UPDATE review_assignments SET status='declined', expired_at=datetime('now'), responded_at=datetime('now') WHERE id=?", x.id);
      afterDecline(x.article_id, x.round, null, true);
    });
    mailEditors(get('SELECT * FROM articles WHERE id=?', x.article_id), 'invitation_expired_editor', { reviewer_name: x.full_name });
    autoReassign(x.article_id);
  }
  for (const x of toRemind) {
    const a = get('SELECT title FROM articles WHERE id=?', x.article_id);
    run("UPDATE review_assignments SET reminded_at=datetime('now') WHERE id=?", x.id);
    sendTemplateMail('reviewer_reminder', x.email, { name: x.full_name, article_title: a.title, days: expire, login_url: panelUrl(`/hakem/${x.id}`) });
  }
  return { reminded: toRemind.length, expired: expired.length };
}
