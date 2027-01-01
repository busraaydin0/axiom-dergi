// Senkron handler'lar için hata yakalama sarmalayıcısı
export const h = (fn) => (req, res, next) => {
  try { fn(req, res, next); } catch (e) { next(e); }
};

export const need = (obj, fields) => {
  for (const f of fields) {
    if (obj[f] === undefined || obj[f] === null || String(obj[f]).trim() === '') {
      const e = new Error(`Zorunlu alan eksik: ${f}`);
      e.status = 400;
      throw e;
    }
  }
};

// Bu turdaki hakem davetlerinin yanıt sayıları (a = articles takma adı)
const cnt = (st, name) => `(SELECT COUNT(*) FROM review_assignments ra WHERE ra.article_id=a.id AND ra.round=a.version AND ${st}) AS ${name}`;
export const RESPONSE_COUNTS = [
  cnt('1', 'reviews_sent'),
  cnt("ra.status='declined' AND ra.expired_at IS NULL", 'reviews_declined'),
  cnt("ra.status='declined' AND ra.expired_at IS NOT NULL", 'reviews_expired'),
  cnt("ra.status IN ('accepted','completed')", 'reviews_accepted'),
  cnt("ra.status='invited'", 'reviews_waiting'),
  cnt("ra.status='completed'", 'reviews_completed'),
].join(',\n');

export const SECRET_KEYS = ['smtp_password', 'brevo_api_key', 'crossref_password', 'zenodo_token'];
