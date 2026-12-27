// Yüklenen dosyalar için ortak yardımcılar.
import fs from 'node:fs';
import path from 'node:path';
import { dataDir } from '../db/index.js';
import { httpError } from './stateMachine.js';

export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(dataDir, 'uploads');

// Kimlik sızdırmayan indirme adı (yazarın verdiği dosya adı kendi adını içerebilir).
export const neutralName = (articleId, version, originalName) =>
  originalName ? `makale-${articleId}-v${version}${path.extname(originalName).toLowerCase()}` : null;

// Yalnızca dosya adını kullanır: proje klasörü taşınsa da eski kayıtlar çalışır.
export function sendUpload(res, storedPath, downloadName) {
  const full = storedPath && path.join(UPLOAD_DIR, path.basename(storedPath));
  if (!full || !fs.existsSync(full)) throw httpError(404, 'Dosya yok');
  res.download(full, downloadName);
}
