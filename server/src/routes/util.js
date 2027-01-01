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
const cnt = (st, name) => `(SELECT COUNT(*) FROM review_assignments ra WHERE ra.article_id=a.id AND ra.round=a.version AND ra.status IN (${st})) AS ${name}`;
export const RESPONSE_COUNTS = [cnt("'declined'", 'reviews_declined'), cnt("'accepted','completed'", 'reviews_accepted'), cnt("'invited'", 'reviews_waiting')].join(',\n');

export const SECRET_KEYS = ['smtp_password', 'crossref_password', 'zenodo_token'];
