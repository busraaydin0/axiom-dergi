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

export const SECRET_KEYS = ['smtp_password', 'crossref_password', 'zenodo_token'];
