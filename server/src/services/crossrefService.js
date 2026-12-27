// Crossref simülasyonu: DOI üretir ve deposit XML metadata'sı hazırlar. Dış ağa çıkmaz.
import { run, getSetting } from '../db/index.js';

const esc = (s = '') => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

export function buildDoi(article) {
  const prefix = getSetting('crossref_prefix', '10.99999');
  const suffix = getSetting('journal_abbrev', 'dergi').toLowerCase();
  return `${prefix}/${suffix}.${new Date().getFullYear()}.${String(article.id).padStart(4, '0')}`;
}

export function buildMetadataXml(article, author, issue) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<doi_batch version="5.3.1" xmlns="http://www.crossref.org/schema/5.3.1">
  <head>
    <doi_batch_id>sim-${article.id}-${Date.now()}</doi_batch_id>
    <depositor><depositor_name>${esc(getSetting('journal_name', 'Axiom'))}</depositor_name>
      <email_address>${esc(getSetting('crossref_depositor_email', 'doi@example.org'))}</email_address></depositor>
  </head>
  <body><journal>
    <journal_metadata><full_title>${esc(getSetting('journal_name', 'Axiom'))}</full_title>
      <issn>${esc(getSetting('journal_issn', '0000-0000'))}</issn></journal_metadata>
    <journal_issue><publication_date><year>${issue?.year ?? ''}</year></publication_date>
      <journal_volume><volume>${issue?.volume ?? ''}</volume></journal_volume><issue>${issue?.number ?? ''}</issue></journal_issue>
    <journal_article publication_type="full_text">
      <titles><title>${esc(article.title)}</title></titles>
      <contributors><person_name sequence="first" contributor_role="author">
        <surname>${esc(author?.full_name)}</surname></person_name></contributors>
      <doi_data><doi>${esc(article.doi)}</doi><resource>${esc(getSetting('site_url', 'http://localhost:5173'))}/makaleler/${article.id}</resource></doi_data>
    </journal_article>
  </journal></body>
</doi_batch>`;
}

export function registerDoi(article, author, issue) {
  const doi = article.doi || buildDoi(article);
  const xml = buildMetadataXml({ ...article, doi }, author, issue);
  const response = { simulated: true, status: 'accepted', doi, message: 'Crossref deposit simüle edildi (dış ağ çağrısı yapılmadı).' };
  run('INSERT INTO integration_logs(provider, article_id, mode, request_payload, response_payload) VALUES (?,?,?,?,?)',
    'crossref', article.id, getSetting('crossref_mode', 'simulate'), xml, JSON.stringify(response));
  return { doi, xml, response };
}
