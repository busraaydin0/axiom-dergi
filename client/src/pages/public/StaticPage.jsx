import { useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { Alert, Loading, useFetch } from '../../components/ui';
import { fmtDate } from '../../api/constants';

// İçerikteki https adresleri tıklanabilir olur; "Ad: https://…" satırında adres yerine ad görünür (ör. dizinler).
const Line = ({ text }) => {
  const named = text.match(/^\s*[-•]?\s*(.+?):\s*(https?:\/\/\S+)\s*$/);
  const link = (url, label) => <a key={url} href={url} target="_blank" rel="noreferrer" className="text-link break-words">{label}</a>;
  if (named) return link(named[2], named[1]);
  return text.split(/(https?:\/\/[^\s<>]+)/).map((x, i) => (i % 2 ? link(x, x) : x));
};

export default function StaticPage() {
  const { slug } = useParams();
  const { data: p, loading, error } = useFetch(() => api.get(`/public/pages/${slug}`), [slug]);
  if (loading) return <Loading />;
  if (error) return <div className="mx-auto max-w-3xl p-10"><Alert>{error}</Alert></div>;
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="font-serif text-3xl font-bold">{p.title}</h1>
      <p className="mt-1 text-xs text-ink-soft">Son güncelleme: {fmtDate(p.updated_at)}</p>
      <div className="mt-6 whitespace-pre-line leading-relaxed text-ink-soft">{p.content.split('\n').map((l, i) => <div key={i} className="min-h-[1.5em]"><Line text={l} /></div>)}</div>
    </div>
  );
}
