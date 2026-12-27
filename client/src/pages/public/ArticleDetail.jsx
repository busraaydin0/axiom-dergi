import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { Alert, Loading, useFetch } from '../../components/ui';
import { DownloadButton } from '../../components/Versions';

const fmt = (s) => {
  if (!s) return '';
  const d = new Date(s.length <= 10 ? s : `${s.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('tr-TR');
};

// Atıf yalnızca sistemde kayıtlı alanlardan kurulur; olmayan parça atlanır.
function buildCitation(a, journalName) {
  const year = a.year || (a.published_at ? String(a.published_at).slice(0, 4) : '');
  const issue = a.volume ? `${a.volume}${a.number ? `(${a.number})` : ''}` : '';
  const parts = [
    `${a.author_name}${year ? ` (${year})` : ''}.`,
    `${a.title}.`,
    [journalName, issue, a.pages].filter(Boolean).join(', ') + (journalName || issue || a.pages ? '.' : ''),
    a.doi ? `DOI: ${a.doi}` : '',
  ].filter((p) => p && p !== '.');
  return parts.join(' ');
}

function Row({ label, children }) {
  if (!children) return null;
  return (
    <div className="py-3">
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</dt>
      <dd className="mt-1 break-words text-sm text-ink">{children}</dd>
    </div>
  );
}

function FullText({ a }) {
  const { data, loading, error } = useFetch(() => (a.has_text ? api.get(`/public/articles/${a.id}/fulltext`) : Promise.resolve(null)), [a.id]);
  return (
    <section className="mt-10" aria-labelledby="tam-metin">
      <h2 id="tam-metin" className="font-serif text-xl font-semibold">Tam metin</h2>
      <span className="gold-rule my-3" />
      {a.file_name && <DownloadButton url={`/public/articles/${a.id}/file`} name={a.file_name} className="btn-primary">Tam metni indir ({a.file_name.split('.').pop().toUpperCase()})</DownloadButton>}
      {loading && a.has_text && <Loading />}
      {error && <Alert>{error}</Alert>}
      {data?.body_text && <p className="mt-5 whitespace-pre-line font-serif text-base leading-[1.8] text-ink">{data.body_text}</p>}
      {!a.file_name && !a.has_text && <p className="text-sm text-ink-soft">Bu makale için tam metin eklenmemiş.</p>}
    </section>
  );
}

export default function ArticleDetail() {
  const { id } = useParams();
  const { data: a, loading, error } = useFetch(() => api.get(`/public/articles/${id}`), [id]);
  const { data: journal } = useFetch(() => api.get('/public/journal'));
  const [copied, setCopied] = useState(false);

  if (loading) return <div className="container-page"><Loading /></div>;
  if (error || !a) return (
    <div className="container-page py-12">
      <Alert>{error || 'Makale bulunamadı'}</Alert>
      <Link to="/makaleler" className="text-link mt-4 inline-block text-sm">← Makaleler</Link>
    </div>
  );

  const citation = buildCitation(a, journal?.name);
  const keywords = (a.keywords || '').split(',').map((k) => k.trim()).filter(Boolean);
  const copy = async () => {
    try { await navigator.clipboard.writeText(citation); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { /* pano erişimi yoksa kullanıcı metni elle seçebilir */ }
  };

  return (
    <article className="container-page py-10 md:py-14">
      <nav aria-label="Konum" className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
        <Link to="/" className="hover:text-brand-600">Ana Sayfa</Link><span aria-hidden="true">/</span>
        <Link to="/makaleler" className="hover:text-brand-600">Makaleler</Link>
        {a.category && <><span aria-hidden="true">/</span><span>{a.category}</span></>}
      </nav>

      <header className="mt-8 max-w-4xl border-b border-gray-300 pb-8">
        <p className="eyebrow">{a.category || 'Araştırma makalesi'}</p>
        <h1 className="mt-3 font-serif text-3xl font-semibold leading-tight md:text-4xl lg:text-[2.6rem]">{a.title}</h1>
        <p className="mt-5 font-serif text-lg text-ink">{a.author_name}</p>
        {a.author_affiliation && <p className="text-sm text-ink-soft">{a.author_affiliation}</p>}
        <p className="mt-4 text-sm text-ink-soft">
          {a.volume && <Link to={`/sayilar/${a.issue_id}`} className="text-link">Cilt {a.volume}, Sayı {a.number} ({a.year})</Link>}
          {a.pages && <span>{a.volume ? ' · ' : ''}s. {a.pages}</span>}
          {a.published_at && <span>{a.volume || a.pages ? ' · ' : ''}Yayın tarihi: {fmt(a.published_at)}</span>}
        </p>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-14">
        <div className="max-w-3xl">
          <section aria-labelledby="ozet">
            <h2 id="ozet" className="font-serif text-xl font-semibold">Özet</h2>
            <span className="gold-rule my-3" />
            <p className="whitespace-pre-line font-serif text-lg leading-[1.8] text-ink">{a.abstract}</p>
          </section>

          <FullText a={a} />

          {keywords.length > 0 && (
            <section className="mt-10" aria-labelledby="anahtar">
              <h2 id="anahtar" className="font-serif text-xl font-semibold">Anahtar kelimeler</h2>
              <span className="gold-rule my-3" />
              <ul className="flex flex-wrap gap-2">
                {keywords.map((k) => (
                  <li key={k}>
                    <Link to={`/makaleler?q=${encodeURIComponent(k)}`} className="inline-block rounded-full border border-gray-300 bg-white px-3 py-1 text-sm text-brand-600 transition-colors hover:border-accent-600 hover:text-accent-600">{k}</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-10" aria-labelledby="atif">
            <h2 id="atif" className="font-serif text-xl font-semibold">Atıf</h2>
            <span className="gold-rule my-3" />
            <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-soft">
              <p className="text-sm leading-relaxed text-ink">{citation}</p>
              <button type="button" onClick={copy} className="btn-ghost mt-4 text-xs">{copied ? 'Kopyalandı ✓' : 'Atıfı kopyala'}</button>
            </div>
          </section>
        </div>

        <aside aria-label="Makale bilgileri">
          <div className="card sticky top-24 p-5">
            <h2 className="font-serif text-lg font-semibold">Makale bilgileri</h2>
            <span className="gold-rule my-3" />
            <dl className="divide-y divide-gray-200">
              <Row label="Dergi">{journal?.name}</Row>
              <Row label="Sayı">{a.volume && <Link to={`/sayilar/${a.issue_id}`} className="text-link">Cilt {a.volume}, Sayı {a.number} ({a.year})</Link>}</Row>
              <Row label="Sayfalar">{a.pages}</Row>
              <Row label="Yayın tarihi">{fmt(a.published_at)}</Row>
              <Row label="Konu alanı">{a.category}</Row>
              <Row label="DOI">{a.doi && <span className="font-mono text-xs">{a.doi}</span>}</Row>
              <Row label="Arşiv kaydı">{a.zenodo_url && <span className="font-mono text-xs">{a.zenodo_url}</span>}</Row>
            </dl>
          </div>
        </aside>
      </div>
    </article>
  );
}
