import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { fmtDate } from '../../api/constants';
import { ArticleCard, Empty, Loading, useFetch } from '../../components/ui';

// Yer tutucu ISSN (0000-0000) gerçek veri sayılmaz, gösterilmez.
const realIssn = (v) => (v && !/^0{4}-?0{3}[0-9X]$/i.test(v) ? v : '');
const issueLabel = (i) => `Cilt ${i.volume}, Sayı ${i.number} (${i.year})`;

const STEPS = [
  ['Gönderim', 'Makale ve dosyalarınızı sisteme yükleyin.'],
  ['Editör incelemesi', 'Editör uygunluğu değerlendirir, hakem atar.'],
  ['Çift kör hakemlik', 'Hakem ve yazar kimlikleri birbirinden gizli kalır.'],
  ['Karar ve yayın', 'Kabul edilen makale sayıya eklenir, DOI alır.'],
];

const PILLARS = [
  ['Çift kör hakemlik', 'Değerlendirme sürecinde yazar ve hakem kimlikleri karşılıklı olarak gizlenir; karar yalnızca bilimsel içeriğe dayanır.'],
  ['Şeffaf editoryal süreç', 'Yazarlar makalelerinin hangi aşamada olduğunu, karar notlarını ve hakem görüşlerini panelden anlık izler.'],
  ['Kalıcı erişim ve atıf', 'Yayımlanan her makale DOI ile tanımlanır ve arşiv kaydı oluşturulur; böylece kalıcı biçimde atıf yapılabilir.'],
];

function Hero() {
  return (
    <section className="relative overflow-hidden bg-brand-600 text-white" style={{ backgroundImage: 'linear-gradient(135deg, #243B53 0%, #1C2E42 100%)' }}>
      <div className="container-page grid items-center gap-12 pb-28 pt-14 md:pt-20 lg:grid-cols-5 lg:pb-32">
        <div className="lg:col-span-3">
          <span className="gold-rule mb-5" />
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">Hakemli akademik dergi</p>
          <h1 className="mt-4 font-serif text-4xl font-semibold leading-[1.15] text-white md:text-5xl">
            Bilimsel çalışmalar için titiz, şeffaf ve erişilebilir bir yayın adresi
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-brand-100 md:text-lg">
            Makalenizi gönderin, editoryal ve hakemlik sürecini adım adım izleyin; yayımlandığında DOI ile kalıcı olarak kayıt altına alınmasını sağlayın.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link to="/kayit" className="btn-gold btn-lg">Makale Gönder</Link>
            <Link to="/makaleler" className="btn-light btn-lg">Makaleleri Keşfet</Link>
          </div>
        </div>

        <aside className="lg:col-span-2" aria-label="Yayın süreci">
          <div className="rounded-lg border border-white/15 bg-white/5 p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Yayın süreci</p>
            <ol className="mt-4 space-y-4">
              {STEPS.map(([t, d], i) => (
                <li key={t} className="flex gap-4">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold/60 font-serif text-sm text-gold">{i + 1}</span>
                  <div><p className="text-sm font-semibold text-white">{t}</p><p className="mt-0.5 text-sm text-brand-200">{d}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </section>
  );
}

function Stats({ data }) {
  const issn = realIssn(data.issn);
  const items = [
    ['Yayımlanan makale', data.stats.articles],
    ['Yayımlanan sayı', data.stats.issues],
    ['Yazar', data.stats.authors],
    ...(issn ? [['ISSN', issn]] : []),
  ];
  return (
    <section className="container-page relative -mt-14 z-10" aria-label="Dergi istatistikleri">
      <dl className={`grid grid-cols-2 divide-gray-200 rounded-lg border border-gray-200 bg-white shadow-lift ${items.length === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'} md:divide-x`}>
        {items.map(([k, v], i) => (
          <div key={k} className={`px-6 py-6 text-center ${items.length === 3 && i === 2 ? 'col-span-2 border-t border-gray-200 md:col-span-1 md:border-t-0' : ''} ${i > 1 ? 'border-t border-gray-200 md:border-t-0' : ''}`}>
            <dd className="font-serif text-3xl font-semibold text-brand-600">{v}</dd>
            <dt className="mt-1 text-xs font-medium uppercase tracking-wide text-ink-soft">{k}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

function FeaturedArticle({ a }) {
  return (
    <article className="card card-hover border-t-2 border-t-accent-600 p-6 md:p-8 lg:p-10">
      <p className="eyebrow">{a.category || 'Makale'}</p>
      <h3 className="mt-3 max-w-4xl font-serif text-2xl font-semibold leading-snug md:text-3xl lg:text-4xl">
        <Link to={`/makaleler/${a.id}`} className="text-brand-600 transition-colors hover:text-accent-600">{a.title}</Link>
      </h3>
      <p className="mt-3 text-sm text-ink-soft">
        {a.author_name}{a.author_affiliation ? ` · ${a.author_affiliation}` : ''}
      </p>
      <p className="mt-4 line-clamp-4 max-w-3xl leading-relaxed text-ink-soft lg:text-lg">{a.abstract}</p>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4 text-xs text-ink-soft">
        <span>{a.volume ? issueLabel(a) : ''}{a.doi && <span className="ml-3 font-mono">DOI: {a.doi}</span>}</span>
        <Link to={`/makaleler/${a.id}`} className="text-link">Makaleyi oku →</Link>
      </div>
    </article>
  );
}

// Ortak makale yerleşimi: ilk makale tam genişlikte ve büyük; kalanlar iki sütun (mobilde tek sütun);
// kalan sayı tekse son kart iki sütunu kaplar.
function ArticleGrid({ items }) {
  const [first, ...rest] = items;
  if (!first) return null;
  return (
    <div className="space-y-6">
      <FeaturedArticle a={first} />
      {rest.length > 0 && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {rest.map((a, i) => (
            <div key={a.id} className={rest.length % 2 === 1 && i === rest.length - 1 ? 'md:col-span-2' : ''}>
              <ArticleCard a={a} to={`/makaleler/${a.id}`} Link={Link} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CurrentIssue({ issue }) {
  const { data, loading } = useFetch(() => api.get(`/public/issues/${issue.id}`), [issue.id]);
  const articles = data?.articles || [];
  return (
    <section className="mt-16 border-y border-gray-200 bg-paper-deep py-14">
      <div className="container-page">
        <div className="mb-8 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="eyebrow">Güncel sayı</p>
            <h2 className="section-title mt-2">Cilt {issue.volume}, Sayı {issue.number}</h2>
            <span className="gold-rule my-4" />
            <p className="text-ink-soft">{issue.title ? `${issue.title} · ` : ''}{issue.year}</p>
            <p className="mt-1 text-sm text-ink-soft">
              {issue.article_count} makale{issue.published_at ? ` · Yayın tarihi: ${fmtDate(issue.published_at)}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to={`/sayilar/${issue.id}`} className="btn-primary">Sayıyı görüntüle</Link>
            <Link to="/sayilar" className="btn-ghost">Tüm sayılar</Link>
          </div>
        </div>
        {loading ? <Loading /> : articles.length ? <ArticleGrid items={articles} /> : <Empty>Bu sayıda henüz yayımlanmış makale yok.</Empty>}
      </div>
    </section>
  );
}

export default function Home() {
  const { data, loading } = useFetch(() => api.get('/public/journal'));
  const { data: issues } = useFetch(() => api.get('/public/issues'));
  const { data: pages } = useFetch(() => api.get('/public/pages'));
  if (loading || !data) return <Loading />;

  const current = issues?.[0]; // API sayıları yıl/cilt/sayı azalan sırada döndürür
  const about = pages?.find((p) => p.slug === 'hakkinda');

  return (
    <>
      <Hero />
      <Stats data={data} />

      {/* Son yayımlanan makaleler: ilk makale tam genişlikte, kalanlar iki sütun, tek kalan son kart iki sütunu kaplar */}
      <section className="container-page mt-16">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Yeni yayınlar</p>
            <h2 className="section-title mt-2">Son yayımlanan makaleler</h2>
          </div>
          <Link to="/makaleler" className="text-link whitespace-nowrap text-sm">Tümü →</Link>
        </div>
        {data.latest.length ? <ArticleGrid items={data.latest} /> : <Empty>Henüz yayımlanmış makale yok.</Empty>}
      </section>

      {/* Duyurular ve konu alanları: makale kartlarının genişliğini kısıtlamaması için ayrı, tam genişlikte satır */}
      <section className="container-page mt-12 grid gap-10 md:grid-cols-2">
        <div>
          <h2 className="font-serif text-xl font-semibold">Duyurular</h2>
          <span className="gold-rule my-3" />
          {data.announcements.length ? (
            <ul className="space-y-3">
              {data.announcements.map((n) => (
                <li key={n.slug} className="card card-hover">
                  <Link to={`/sayfa/${n.slug}`} className="font-semibold text-brand-600 hover:text-accent-600">{n.title}</Link>
                  <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{n.content}</p>
                  <p className="mt-2 text-xs text-gray-500">{fmtDate(n.updated_at)}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-soft">Şu an duyuru yok.</p>}
        </div>
        {data.categories.length > 0 && (
          <div>
            <h2 className="font-serif text-xl font-semibold">Konu alanları</h2>
            <span className="gold-rule my-3" />
            <div className="flex flex-wrap gap-2">
              {data.categories.map((c) => (
                <Link key={c.id} to={`/makaleler?category=${c.id}`} className="rounded-full border border-gray-300 bg-white px-3 py-1 text-sm text-brand-600 transition-colors hover:border-accent-600 hover:text-accent-600">{c.name}</Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {current && <CurrentIssue issue={current} />}

      <section className="container-page mt-16">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">Derginin kimliği</p>
          <h2 className="section-title mt-2">Akademik titizlik, açık ve izlenebilir bir süreçle buluşur</h2>
          <span className="gold-rule mx-auto my-4" />
          <p className="leading-relaxed text-ink-soft">
            Dergi, özgün araştırmaların bağımsız hakemler tarafından değerlendirilmesini ve her aşamanın kayıt altına alınmasını esas alır.
          </p>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {PILLARS.map(([t, d]) => (
            <div key={t} className="card border-t-2 border-t-gold p-6">
              <h3 className="font-serif text-lg font-semibold">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{d}</p>
            </div>
          ))}
        </div>
        {about && (
          <p className="mt-8 text-center text-sm">
            <Link to={`/sayfa/${about.slug}`} className="text-link">{about.title} →</Link>
          </p>
        )}
      </section>
    </>
  );
}
