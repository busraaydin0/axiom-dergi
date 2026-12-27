import { useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { Alert, Loading, useFetch } from '../../components/ui';
import { fmtDate } from '../../api/constants';

export default function StaticPage() {
  const { slug } = useParams();
  const { data: p, loading, error } = useFetch(() => api.get(`/public/pages/${slug}`), [slug]);
  if (loading) return <Loading />;
  if (error) return <div className="mx-auto max-w-3xl p-10"><Alert>{error}</Alert></div>;
  return (
    <div className="mx-auto max-w-3xl px-5 py-12">
      <h1 className="font-serif text-3xl font-bold">{p.title}</h1>
      <p className="mt-1 text-xs text-ink-soft">Son güncelleme: {fmtDate(p.updated_at)}</p>
      <div className="mt-6 whitespace-pre-line leading-relaxed text-ink-soft">{p.content}</div>
    </div>
  );
}
