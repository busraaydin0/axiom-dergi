import { useEffect, useRef, useState, useCallback } from 'react';
import { STATUS } from '../api/constants';

export const StatusBadge = ({ status, map = STATUS }) => {
  const s = map[status] || { label: status, cls: 'bg-gray-100 text-gray-700' };
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>;
};

export const Field = ({ label, hint, children }) => (
  <div>
    <label className="label">{label}</label>
    {children}
    {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
  </div>
);

export const PageTitle = ({ title, sub, action }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-2xl font-bold text-ink">{title}</h1>
      {sub && <p className="mt-1 text-sm text-ink-soft">{sub}</p>}
    </div>
    {action}
  </div>
);

export const Alert = ({ type = 'error', children }) =>
  children ? (
    <div className={`rounded-md border px-4 py-3 text-sm ${type === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-green-200 bg-green-50 text-green-800'}`}>
      {children}
    </div>
  ) : null;

export const Empty = ({ children }) => <p className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-ink-soft">{children}</p>;
export const Loading = () => <p className="py-10 text-center text-sm text-ink-soft">Yükleniyor…</p>;

// Veri çekme kancası. live: sayfa açıkken 5 saniyede bir ve sekmeye dönünce sessizce yeniler.
export function useFetch(fn, deps = [], { live = false } = {}) {
  const seq = useRef(0); // geciken eski yanıt yeni veriyi ezmesin
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback((silent = false) => {
    const n = ++seq.current;
    if (!silent) setLoading(true);
    return fn().then(d => { if (n === seq.current) { setData(d); setError(''); } })
      .catch(e => { if (n === seq.current && !silent) setError(e.message); })
      .finally(() => { if (n === seq.current) setLoading(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!live) return undefined;
    const tick = () => { if (document.visibilityState === 'visible') load(true); };
    const t = setInterval(tick, 5000);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); window.removeEventListener('focus', tick); document.removeEventListener('visibilitychange', tick); };
  }, [load, live]);
  return { data, error, loading, reload: () => load(), setData };
}

// Eylem çalıştırıcı: hata/başarı mesajlarını yönetir
export function useAction() {
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn, successMsg = '') => {
    setBusy(true); setError(''); setOk('');
    try { const r = await fn(); if (successMsg) setOk(successMsg); return r; }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  return { run, error, ok, busy, setError, setOk };
}

export const Table = ({ head, children }) => (
  <div className="overflow-x-auto rounded-xl border border-gray-200">
    <table className="min-w-full divide-y divide-gray-200 bg-white">
      <thead className="bg-gray-50"><tr>{head.map(h => <th key={h} className="th">{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-gray-100">{children}</tbody>
    </table>
  </div>
);

export const ArticleCard = ({ a, to, Link }) => (
  <article className="card card-hover flex h-full flex-col">
    <p className="eyebrow">{a.category || 'Makale'}</p>
    <h3 className="mt-2 font-serif text-lg font-semibold leading-snug">
      <Link to={to} className="text-brand-600 transition-colors hover:text-accent-600">{a.title}</Link>
    </h3>
    <p className="mt-1.5 text-sm text-ink-soft">{a.author_name}{a.volume ? ` · Cilt ${a.volume}, Sayı ${a.number} (${a.year})` : ''}</p>
    <p className="mb-4 mt-3 line-clamp-3 text-sm leading-relaxed text-ink-soft">{a.abstract}</p>
    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-3 text-xs text-ink-soft">
      {a.doi ? <span className="min-w-0 truncate">DOI: <span className="font-mono">{a.doi}</span></span> : <span />}
      <Link to={to} className="font-medium text-brand-600 hover:text-accent-600">Oku →</Link>
    </div>
  </article>
);
