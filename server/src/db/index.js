import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// DATA_DIR: kalıcı disk bağlandığında veritabanı ve yüklemeler oraya yazılır.
export const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', '..');
fs.mkdirSync(dataDir, { recursive: true });
export const dbFile = process.env.DB_FILE || path.join(dataDir, 'data.sqlite');

// Zip'ten salt okunur çıkan veritabanı kayıt yapılmasını engeller: yazma iznini aç, olmazsa açıkça söyle.
if (fs.existsSync(dbFile)) {
  try { fs.accessSync(dbFile, fs.constants.W_OK); }
  catch {
    try { fs.chmodSync(dbFile, fs.statSync(dbFile).mode | 0o200); }
    catch { throw new Error(`Veritabanı salt okunur ve izni değiştirilemedi: ${dbFile}`); }
  }
}

export const db = new DatabaseSync(dbFile);
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

// Eski veritabanlarını yeni şemaya taşı (tekrar çalıştırmak zararsızdır).
const hasCol = (t, c) => db.prepare(`PRAGMA table_info(${t})`).all().some(x => x.name === c);
if (!hasCol('users', 'reviewer_requested')) db.exec('ALTER TABLE users ADD COLUMN reviewer_requested INTEGER NOT NULL DEFAULT 0');
if (!hasCol('article_events', 'internal_note')) db.exec("ALTER TABLE article_events ADD COLUMN internal_note TEXT DEFAULT ''");
db.exec(`
  UPDATE article_events SET internal_note = note, note = 'Hakem atandı' WHERE note LIKE 'Hakem atandı: %';
  UPDATE article_events SET internal_note = note, note = 'Ek hakem atandı' WHERE note LIKE 'Ek hakem atandı: %';
`);
// Sürüm kaydı olmayan makaleler için güncel hali ilk kayıt olarak ekler.
export const backfillVersions = () => db.exec(`
  INSERT INTO article_versions(article_id, version, title, abstract, keywords, body_text, file_name, file_path, created_at)
    SELECT id, version, title, abstract, keywords, body_text, file_name, file_path, updated_at FROM articles a
    WHERE NOT EXISTS (SELECT 1 FROM article_versions v WHERE v.article_id = a.id);
`);
backfillVersions();

// Küçük yardımcılar
export const all = (sql, ...p) => db.prepare(sql).all(...p);
export const get = (sql, ...p) => db.prepare(sql).get(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);

// İç içe çağrılabilir: dıştaki BEGIN/COMMIT, içtekiler SAVEPOINT kullanır.
let depth = 0;
export function tx(fn) {
  const sp = `sp_${depth}`;
  db.exec(depth === 0 ? 'BEGIN' : `SAVEPOINT ${sp}`);
  depth++;
  try {
    const r = fn();
    depth--;
    db.exec(depth === 0 ? 'COMMIT' : `RELEASE ${sp}`);
    return r;
  } catch (e) {
    depth--;
    db.exec(depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${sp}; RELEASE ${sp}`);
    throw e;
  }
}

export function getSetting(key, fallback = '') {
  const r = get('SELECT value FROM settings WHERE key = ?', key);
  return r ? r.value : fallback;
}
export function setSetting(key, value) {
  run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, String(value ?? ''));
}
