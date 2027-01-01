// Yüklenen dosyalar için ortak yardımcılar.
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { dataDir } from '../db/index.js';
import { httpError } from './stateMachine.js';

export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(dataDir, 'uploads');

export const upload = multer({
  dest: UPLOAD_DIR,
  defParamCharset: 'utf8', // Türkçe dosya adları bozulmasın
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /\.(pdf|docx?|odt|txt|md|tex)$/i.test(file.originalname);
    cb(ok ? null : httpError(400, 'Desteklenen dosya türleri: pdf, doc, docx, odt, txt, md, tex'), ok);
  },
});

// Hakemin eklediği dosyanın tarafsız adı
export const reviewFileName = (a) => (a.file_name ? `hakem-degerlendirmesi-${a.id}${path.extname(a.file_name).toLowerCase()}` : null);

// Kimlik sızdırmayan indirme adı (yazarın verdiği dosya adı kendi adını içerebilir).
export const neutralName = (articleId, version, originalName) =>
  originalName ? `makale-${articleId}-v${version}${path.extname(originalName).toLowerCase()}` : null;

// Yalnızca dosya adını kullanır: proje klasörü taşınsa da eski kayıtlar çalışır.
export function sendUpload(res, storedPath, downloadName) {
  const full = storedPath && path.join(UPLOAD_DIR, path.basename(storedPath));
  if (!full || !fs.existsSync(full)) throw httpError(404, 'Dosya yok');
  res.download(full, downloadName);
}
