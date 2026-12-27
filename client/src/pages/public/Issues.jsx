import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { Alert, Empty, Loading, useFetch } from '../../components/ui';

// Veritabanından 'YYYY-MM-DD' veya 'YYYY-MM-DD HH:MM:SS' (UTC) biçiminde gelen tarihi güvenle biçimlendirir
const fmt = (s) => {
  if (!s) return '';
  const d = new Date(s.length <= 10 ? s : `${s.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('tr-TR');
};

export function Issues() {
  const { data, loading } = useFetch(() => api.get('/public/issues'));
  if (loading) return <div className="container-page"><Loading /></div>;

  // Yıllara göre grupla (API zaten yıl/cilt/sayı azalan sırada verir)
  const years = [];
  (data || []).forEach((i) => {
    let g = years.find((y) => y.year === i.year);
    if (!g) { g = { year: i.year, items: [] }; years.push(g); }
    g.items.push(i);
  });
  const latestId = data?.[0]?.id;
  const total = (data || []).reduce((s, i) => s + i.article_count, 0);

  return (
    <div className="container-page py-10 md:py-14">
      <header className="max-w-2xl">
        <p className="eyebrow">Arşiv</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold md:text-4xl">Sayı arşivi</h1>
        <span className="gold-rule my-4" />
        <p className="text-ink-soft">Cilt ve sayılara göre yayımlanmış içerikler.
          {data?.length ? <> Arşivde <b className="text-brand-600">{data.length}</b> sayı ve <b className="text-brand-600">{total}</b> makale bulunuyor.</> : null}
        </p>
      </header>

      {years.length ? (
        <div className="mt-10 space-y-12">
          {years.map((g) => (
            <section key={g.year} aria-label={`${g.year} yılı sayıları`}>
              <div className="mb-5 flex items-center gap-4">
                <h2 className="font-serif text-2xl font-semibold">{g.year}</h2>
                <span className="h-px flex-1 bg-gray-300" />
              </div>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {g.items.map((i) => (
                  <Link key={i.id} to={`/sayilar/${i.id}`} className="card card-hover group flex h-full flex-col border-t-2 border-t-gold p-6">
                    <div className="flex min-h-[1.5rem] items-center justify-between gap-3">
                      <p className="eyebrow">Cilt {i.volume} · Sayı {i.number}</p>
                      {i.id === latestId && <span className="rounded-full bg-accent-50 px-2.5 py-0.5 text-xs font-medium text-accent-600">Güncel</span>}
                    </div>
                    <h3 className="mt-3 font-serif text-xl font-semibold leading-snug group-hover:text-accent-600">{i.title || `Cilt ${i.volume}, Sayı ${i.number}`}</h3>
                    <p className="mb-5 mt-1 text-sm text-ink-soft">{i.year}{i.status !== 'published' ? ' · Hazırlanıyor' : i.published_at ? ` · ${fmt(i.published_at)}` : ''}</p>
                    <div className="mt-auto flex items-center justify-between border-t border-gray-200 pt-4 text-sm">
                      <span className="text-ink-soft">{i.article_count} makale</span>
                      <span className="font-medium text-brand-600 group-hover:text-accent-600">İçindekiler →</span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : <div className="mt-10"><Empty>Henüz yayımlanmış sayı yok.</Empty></div>}
    </div>
  );
}

export function IssueDetail() {
  const { id } = useParams();
  const { data: i, loading, error } = useFetch(() => api.get(`/public/issues/${id}`), [id]);
  if (loading) return <div className="container-page"><Loading /></div>;
  if (error || !i) return <div className="container-page py-12"><Alert>{error || 'Sayı bulunamadı'}</Alert><Link to="/sayilar" className="text-link mt-4 inline-block text-sm">← Sayı arşivi</Link></div>;

  return (
    <div className="container-page py-10 md:py-14">
      <nav aria-label="Konum" className="text-sm text-ink-soft">
        <Link to="/sayilar" className="text-link">← Sayı arşivi</Link>
      </nav>

      <header className="mt-6 border-b border-gray-300 pb-8">
        <p className="eyebrow">{i.year}{i.status !== 'published' ? ' · Hazırlanıyor' : ''}</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold md:text-4xl">Cilt {i.volume}, Sayı {i.number}</h1>
        <span className="gold-rule my-4" />
        {i.title && <p className="text-lg text-ink-soft">{i.title}</p>}
        <p className="mt-2 text-sm text-ink-soft">
          {i.articles.length} makale{i.published_at && i.status === 'published' ? ` · Yayın tarihi: ${fmt(i.published_at)}` : ''}
        </p>
      </header>

      <section className="mt-8" aria-label="İçindekiler">
        <h2 className="font-serif text-xl font-semibold">İçindekiler</h2>
        {i.articles.length ? (
          <ol className="mt-4 divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white shadow-soft">
            {i.articles.map((a, n) => (
              <li key={a.id} className="flex gap-4 p-5 md:gap-6 md:p-6">
                <span className="w-8 shrink-0 font-serif text-xl text-gold-600">{String(n + 1).padStart(2, '0')}</span>
                <div className="min-w-0 flex-1">
                  {a.category && <p className="eyebrow">{a.category}</p>}
                  <h3 className="mt-1 font-serif text-lg font-semibold leading-snug md:text-xl">
                    <Link to={`/makaleler/${a.id}`} className="text-brand-600 transition-colors hover:text-accent-600">{a.title}</Link>
                  </h3>
                  <p className="mt-1 text-sm text-ink-soft">{a.author_name}{a.author_affiliation ? ` · ${a.author_affiliation}` : ''}</p>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-soft">{a.abstract}</p>
                  {a.doi && <p className="mt-2 break-all text-xs text-ink-soft">DOI: <span className="font-mono">{a.doi}</span></p>}
                </div>
                {a.pages && <span className="hidden shrink-0 text-sm text-ink-soft sm:block">s. {a.pages}</span>}
              </li>
            ))}
          </ol>
        ) : <div className="mt-4"><Empty>Bu sayıda henüz yayımlanmış makale yok.</Empty></div>}
      </section>
    </div>
  );
}
