// Zenodo simülasyonu: arşiv kaydı (deposition) oluşturur. Dış ağa çıkmaz.
import { run, getSetting } from '../db/index.js';

export function archiveArticle(article, author) {
  const id = String(9000000 + article.id * 7);
  const metadata = {
    title: article.title,
    upload_type: 'publication',
    publication_type: 'article',
    description: article.abstract,
    creators: [{ name: author?.full_name || '', affiliation: author?.affiliation || '' }],
    keywords: (article.keywords || '').split(',').map(s => s.trim()).filter(Boolean),
    doi: article.doi || undefined,
    license: getSetting('zenodo_license', 'cc-by-4.0'),
  };
  const response = {
    simulated: true,
    id,
    links: { html: `https://zenodo.org/records/${id}` },
    state: 'done',
    message: 'Zenodo kaydı simüle edildi (dış ağ çağrısı yapılmadı).',
  };
  run('INSERT INTO integration_logs(provider, article_id, mode, request_payload, response_payload) VALUES (?,?,?,?,?)',
    'zenodo', article.id, getSetting('zenodo_mode', 'simulate'), JSON.stringify(metadata, null, 2), JSON.stringify(response));
  return { id, url: response.links.html, metadata, response };
}
