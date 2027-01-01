import { Router } from 'express';
import { all, get, getSetting } from '../db/index.js';
import { httpError } from '../services/stateMachine.js';
import { neutralName, sendUpload } from '../services/files.js';
import { h } from './util.js';

const r = Router();

const ART_SELECT = `
  SELECT a.id,a.title,a.abstract,a.keywords,a.doi,a.zenodo_url,a.pages,a.published_at,a.issue_id,
         c.name AS category, u.full_name AS author_name, u.affiliation AS author_affiliation,
         i.volume,i.number,i.year
  FROM articles a
  LEFT JOIN categories c ON c.id=a.category_id
  JOIN users u ON u.id=a.author_id
  LEFT JOIN issues i ON i.id=a.issue_id
  WHERE a.status='published'`;

r.get('/journal', h((_req, res) => {
  res.json({
    name: getSetting('journal_name'), issn: getSetting('journal_issn'),
    stats: {
      articles: get("SELECT COUNT(*) c FROM articles WHERE status='published'").c,
      issues: get("SELECT COUNT(*) c FROM issues WHERE status='published'").c,
      authors: get("SELECT COUNT(DISTINCT author_id) c FROM articles WHERE status='published'").c,
    },
    home: Object.fromEntries(['home_title', 'home_intro', 'home_about_title', 'home_about_text'].map(k => [k.slice(5), getSetting(k)])),
    categories: all('SELECT * FROM categories ORDER BY name'),
    announcements: all("SELECT slug,title,content,updated_at FROM pages WHERE kind='announcement' AND published=1 ORDER BY updated_at DESC, id DESC LIMIT 5"),
    latest: all(`${ART_SELECT} ORDER BY a.published_at DESC, a.id DESC LIMIT 6`),
  });
}));

r.get('/articles', h((req, res) => {
  const { q, category, issue } = req.query;
  let sql = ART_SELECT; const p = [];
  if (q) { sql += ' AND (a.title LIKE ? OR a.keywords LIKE ? OR a.abstract LIKE ?)'; p.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (category) { sql += ' AND a.category_id = ?'; p.push(Number(category)); }
  if (issue) { sql += ' AND a.issue_id = ?'; p.push(Number(issue)); }
  res.json(all(sql + ' ORDER BY a.published_at DESC, a.id DESC', ...p));
}));

r.get('/articles/:id', h((req, res) => {
  const a = get(`${ART_SELECT} AND a.id = ?`, Number(req.params.id));
  if (!a) return res.status(404).json({ error: 'Makale bulunamadı' });
  const f = get("SELECT file_name, version, COALESCE(body_text,'') <> '' AS has_text FROM articles WHERE id=?", a.id);
  res.json({ ...a, has_text: !!f.has_text, file_name: neutralName(a.id, f.version, f.file_name) });
}));

// Açık erişim: yalnızca yayımlanmış makalelerin tam metni
const published = (id) => {
  const a = get("SELECT id,version,body_text,file_name,file_path FROM articles WHERE id=? AND status='published'", Number(id));
  if (!a) throw httpError(404, 'Makale bulunamadı');
  return a;
};
r.get('/articles/:id/fulltext', h((req, res) => res.json({ body_text: published(req.params.id).body_text })));
r.get('/articles/:id/file', h((req, res) => {
  const a = published(req.params.id);
  sendUpload(res, a.file_path, neutralName(a.id, a.version, a.file_name));
}));

r.get('/issues', h((_req, res) => {
  res.json(all(`SELECT i.*, (SELECT COUNT(*) FROM articles a WHERE a.issue_id=i.id AND a.status='published') AS article_count
    FROM issues i WHERE i.status='published' OR EXISTS (SELECT 1 FROM articles a WHERE a.issue_id=i.id AND a.status='published')
    ORDER BY i.year DESC, i.volume DESC, i.number DESC`));
}));

// Yazarın hedef sayı seçebilmesi için planlanan sayılar (yayınlanmış sayılar kapalı kabul edilir)
r.get('/target-issues', h((_req, res) => {
  res.json(all("SELECT id,volume,number,year,title FROM issues WHERE status='planned' ORDER BY year, volume, number"));
}));

r.get('/issues/:id', h((req, res) => {
  const i = get('SELECT * FROM issues WHERE id = ?', Number(req.params.id));
  if (!i) return res.status(404).json({ error: 'Sayı bulunamadı' });
  res.json({ ...i, articles: all(`${ART_SELECT} AND a.issue_id = ? ORDER BY a.pages`, i.id) });
}));

r.get('/pages', h((_req, res) => res.json(all("SELECT slug,title,kind,in_menu,menu_order,menu_group FROM pages WHERE published=1 AND kind != 'announcement' ORDER BY menu_order, id"))));
r.get('/pages/:slug', h((req, res) => {
  const p = get('SELECT slug,title,kind,content,updated_at FROM pages WHERE slug=? AND published=1', req.params.slug);
  if (!p) return res.status(404).json({ error: 'Sayfa bulunamadı' });
  res.json(p);
}));

export default r;
