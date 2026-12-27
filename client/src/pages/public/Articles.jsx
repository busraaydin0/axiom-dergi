import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { ArticleCard, Empty, Loading, useFetch } from '../../components/ui';

export default function Articles() {
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') || '', category = sp.get('category') || '';
  const { data: cats } = useFetch(() => api.get('/public/journal'));
  const { data, loading } = useFetch(() => api.get(`/public/articles?q=${encodeURIComponent(q)}&category=${category}`), [q, category]);
  const set = (k, v) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n); };
  const activeCategory = cats?.categories.find((c) => String(c.id) === category);
  const filtered = !!(q || category);

  return (
    <div className="container-page py-10 md:py-14">
      <header className="max-w-2xl">
        <p className="eyebrow">Arşiv</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold md:text-4xl">Makaleler</h1>
        <span className="gold-rule my-4" />
        <p className="text-ink-soft">Yayımlanmış makaleler arasında başlık, özet veya anahtar kelimeyle arama yapın.</p>
      </header>

      <div className={`card mt-8 grid gap-4 p-4 md:items-end md:p-5 ${filtered ? 'md:grid-cols-[1fr_280px_auto]' : 'md:grid-cols-[1fr_280px]'}`}>
        <div>
          <label htmlFor="ara" className="label">Arama</label>
          {/* key: adres çubuğundaki arama değiştiğinde (ör. filtre temizlenince) alan da güncellenir */}
          <input id="ara" key={q} className="input" placeholder="Başlık, özet veya anahtar kelime…" defaultValue={q}
            onKeyDown={(e) => e.key === 'Enter' && set('q', e.target.value)} onBlur={(e) => set('q', e.target.value)} />
        </div>
        <div>
          <label htmlFor="konu" className="label">Konu alanı</label>
          <select id="konu" className="input" value={category} onChange={(e) => set('category', e.target.value)}>
            <option value="">Tüm konular</option>
            {cats?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {filtered && <button type="button" onClick={() => setSp(new URLSearchParams())} className="btn-ghost">Filtreleri temizle</button>}
      </div>

      <div className="mb-5 mt-8 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-soft" aria-live="polite">
        <p>
          {loading ? 'Makaleler yükleniyor…' : <><span className="font-semibold text-brand-600">{data?.length ?? 0}</span> makale listeleniyor</>}
          {q && <> · arama: <span className="font-medium text-ink">“{q}”</span></>}
          {activeCategory && <> · konu: <span className="font-medium text-ink">{activeCategory.name}</span></>}
        </p>
        <Link to="/sayilar" className="text-link">Sayı arşivine git →</Link>
      </div>

      {loading ? <Loading /> : data?.length ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {data.map((a) => <ArticleCard key={a.id} a={a} to={`/makaleler/${a.id}`} Link={Link} />)}
        </div>
      ) : (
        <Empty>{filtered ? 'Bu ölçütlere uyan makale bulunamadı. Filtreleri temizleyip tekrar deneyin.' : 'Henüz yayımlanmış makale yok.'}</Empty>
      )}
    </div>
  );
}
