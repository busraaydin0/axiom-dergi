import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { ASSIGN_STATUS, RECOMMENDATION, fmtDate } from '../../api/constants';
import { Alert, Empty, Loading, useAction, useFetch } from '../../components/ui';
import { DownloadButton } from '../../components/Versions';
import { useConfirm } from '../../components/Confirm';

// --- Hakem paneline özgü görsel yardımcılar (ortak bileşenlere dokunulmaz) ---
const TONE = {
  invited: 'bg-gold-100 text-gold-700 ring-1 ring-gold-200',
  accepted: 'bg-brand-100 text-brand-700',
  declined: 'bg-accent-600/10 text-accent-600',
  completed: 'bg-emerald-50 text-emerald-800',
};
const Badge = ({ status }) => (
  <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[status] || 'bg-gray-100 text-gray-700'}`}>{ASSIGN_STATUS[status]?.label || status}</span>
);

const Header = ({ eyebrow, title, sub, action }) => (
  <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6">
    <div className="min-w-0">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1 className="mt-1 break-words font-serif text-2xl font-semibold text-brand-600 md:text-3xl">{title}</h1>
      {sub && <p className="mt-2 text-sm text-ink-soft">{sub}</p>}
    </div>
    {action}
  </header>
);

const Section = ({ title, hint, children, className = '' }) => (
  <section className={`card ${className}`}>
    {title && <h2 className="font-serif text-lg font-semibold text-brand-600">{title}{hint && <span className="ml-2 font-sans text-xs font-normal text-ink-soft">{hint}</span>}</h2>}
    <div className={title ? 'mt-3' : ''}>{children}</div>
  </section>
);

function F({ id, label, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

export function ReviewerList() {
  const { data, loading } = useFetch(() => api.get('/reviewer/assignments'), [], { live: true });
  if (loading) return <Loading />;
  const list = data || [];
  const stats = [
    ['Yanıt bekleyen', list.filter(a => a.status === 'invited').length],
    ['Değerlendirmede', list.filter(a => a.status === 'accepted').length],
    ['Tamamlanan', list.filter(a => a.status === 'completed').length],
  ];
  return (
    <>
      <Header eyebrow="Hakem paneli" title="Hakemlik istekleri" sub="Size atanan makaleler. Çift kör sistemde yazar kimliği gösterilmez." />
      {list.length > 0 && (
        <dl className="mb-6 grid grid-cols-3 gap-3">
          {stats.map(([k, v]) => (
            <div key={k} className="card border-t-2 border-t-gold p-4">
              <dd className="font-serif text-2xl font-semibold text-brand-600">{v}</dd>
              <dt className="mt-0.5 text-xs text-ink-soft">{k}</dt>
            </div>
          ))}
        </dl>
      )}
      {list.length ? (
        <>
          <div className="hidden overflow-hidden rounded-lg border border-gray-200 bg-white shadow-soft md:block">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-paper"><tr>{['Makale', 'Durum', 'Son tarih', 'Öneriniz'].map(h => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gray-100">
                {list.map(a => (
                  <tr key={a.id} className="hover:bg-paper/60">
                    <td className="td max-w-md font-medium"><Link to={`/panel/hakem/${a.id}`} className="font-serif text-base text-brand-600 hover:text-accent-600">{a.title}</Link></td>
                    <td className="td"><Badge status={a.status} /></td>
                    <td className="td whitespace-nowrap text-ink-soft">{fmtDate(a.due_date)}</td>
                    <td className="td">{a.recommendation ? `${RECOMMENDATION[a.recommendation]} (${a.score}/10)` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 md:hidden">
            {list.map(a => (
              <li key={a.id} className="card">
                <Link to={`/panel/hakem/${a.id}`} className="font-serif text-lg font-semibold leading-snug text-brand-600">{a.title}</Link>
                <div className="mt-2"><Badge status={a.status} /></div>
                <p className="mt-2 text-xs text-ink-soft">Son tarih: {fmtDate(a.due_date)}{a.recommendation ? ` · Öneriniz: ${RECOMMENDATION[a.recommendation]} (${a.score}/10)` : ''}</p>
              </li>
            ))}
          </ul>
        </>
      ) : <Empty>Şu an size atanmış makale yok.</Empty>}
    </>
  );
}

export function ReviewerDetail() {
  const { id } = useParams();
  const { data: a, loading, reload } = useFetch(() => api.get(`/reviewer/assignments/${id}`), [id], { live: true });
  const act = useAction();
  const [confirm, dialog] = useConfirm();
  const [file, setFile] = useState(null);
  const [f, setF] = useState({ score: 7, recommendation: 'minor_revision', comments_to_author: '', comments_to_editor: '' });
  if (loading || !a) return <Loading />;
  const respond = async (accept) => { if (!accept && !(await confirm({ title: 'Daveti reddetmek istediğinize emin misiniz?', ok: 'Evet, reddet', danger: true, math: false, body: <p>Editöre bilgi verilecek. Bu yanıt sonradan değiştirilemez.</p> }))) return; if (await act.run(() => api.post(`/reviewer/assignments/${id}/respond`, { accept }), accept ? 'Davet kabul edildi.' : 'Davet reddedildi.')) reload(); };
  const submit = async (e) => {
    e.preventDefault();
    if (!(await confirm({ title: 'Değerlendirmeyi göndermek istediğinize emin misiniz?', ok: 'Evet, gönder', body: <p>Öneriniz: <b>{RECOMMENDATION[f.recommendation]}</b>, puanınız: <b>{f.score}/10</b>{file && <>, ek dosya: <b>{file.name}</b></>}. Gönderdikten sonra değiştiremezsiniz.</p> }))) return;
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => fd.append(k, v));
    if (file) fd.append('file', file);
    if (await act.run(() => api.post(`/reviewer/assignments/${id}/review`, fd), 'Değerlendirme gönderildi.')) reload();
  };

  return (
    <>
      {dialog}
      <Link to="/panel/hakem" className="text-link text-sm">← İstekler</Link>
      <div className="mt-4"><Header eyebrow={`Tur ${a.round}`} title={a.title} sub={`Son tarih: ${fmtDate(a.due_date)}`} action={<Badge status={a.status} />} /></div>
      <div className="space-y-6">
        <Alert>{act.error}</Alert><Alert type="ok">{act.ok}</Alert>

        {a.closed && ['invited', 'accepted'].includes(a.status) && <Empty>Bu makale için değerlendirme süreci kapandı.</Empty>}
        {a.status === 'invited' && !a.closed && (
          <section className="card flex flex-wrap items-center justify-between gap-4 border-l-4 border-l-gold bg-gold-100/40">
            <p className="max-w-xl text-sm leading-relaxed">Bu makaleyi değerlendirmeyi kabul ediyor musunuz? Tam metin kabulden sonra açılır.</p>
            <div className="flex gap-2"><button className="btn-ghost" onClick={() => respond(false)} disabled={act.busy}>Reddet</button><button className="btn-primary" onClick={() => respond(true)} disabled={act.busy}>Kabul et</button></div>
          </section>
        )}
        {a.status === 'declined' && <Empty>Bu daveti reddettiniz.</Empty>}

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Section title="Özet">
              <p className="whitespace-pre-line font-serif text-base leading-[1.8] text-ink">{a.abstract}</p>
              <p className="mt-4 text-xs text-ink-soft">Anahtar kelimeler: {a.keywords}</p>
            </Section>

            {(a.status === 'accepted' || a.status === 'completed') && (
              <Section title="Makale metni">
                {a.file_name && <DownloadButton url={`/reviewer/assignments/${a.id}/file`} name={a.file_name} className="btn-primary" />}
                {a.body_text && <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border border-gray-200 bg-paper p-4 font-sans text-sm leading-relaxed">{a.body_text}</pre>}
              </Section>
            )}
          </div>

          <div className="space-y-6">
            {a.status === 'accepted' && !a.closed && (
              <form onSubmit={submit} className="card space-y-5 border-t-2 border-t-accent-600">
                <h2 className="font-serif text-lg font-semibold text-brand-600">Değerlendirme formu</h2>
                <F id="score" label={`Puan: ${f.score}/10`}><input id="score" name="score" type="range" min="1" max="10" value={f.score} onChange={e => setF({ ...f, score: +e.target.value })} className="w-full accent-brand-600" /></F>
                <F id="recommendation" label="Öneri"><select id="recommendation" name="recommendation" className="input" value={f.recommendation} onChange={e => setF({ ...f, recommendation: e.target.value })}>{Object.entries(RECOMMENDATION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></F>
                <F id="comments_to_author" label="Yazara yorumlar" hint="Yazara anonim olarak iletilir"><textarea id="comments_to_author" name="comments_to_author" required rows={8} className="input" value={f.comments_to_author} onChange={e => setF({ ...f, comments_to_author: e.target.value })} /></F>
                <F id="comments_to_editor" label="Editöre gizli not" hint="Yazar görmez"><textarea id="comments_to_editor" name="comments_to_editor" rows={4} className="input" value={f.comments_to_editor} onChange={e => setF({ ...f, comments_to_editor: e.target.value })} /></F>
                <F id="review_file" label="Düzeltme dosyası (isteğe bağlı)" hint="Üzerinde düzeltme yaptığınız dosya. Yazar da görür; dosyada adınız geçmesin. En fazla 10 MB."><input id="review_file" name="file" type="file" accept=".pdf,.doc,.docx,.odt,.txt,.md,.tex" className="input" onChange={e => setFile(e.target.files[0] || null)} /></F>
                <button className="btn-primary btn-lg w-full" disabled={act.busy}>{act.busy ? 'Gönderiliyor…' : 'Değerlendirmeyi gönder'}</button>
              </form>
            )}

            {a.status === 'completed' && (
              <Section title="Gönderdiğiniz değerlendirme">
                <p className="text-sm font-medium text-brand-600">Öneri: {RECOMMENDATION[a.recommendation]} · Puan: {a.score}/10</p>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{a.comments_to_author}</p>
                {a.review_file && <p className="mt-3 text-sm text-ink-soft">Eklediğiniz dosya: {a.review_file}</p>}
              </Section>
            )}

            {((a.status === 'invited' && !a.closed) || a.status === 'declined') && (
              <Section title="Değerlendirme">
                <p className="text-sm text-ink-soft">{a.status === 'invited' ? 'Değerlendirme formu daveti kabul ettikten sonra açılır.' : 'Daveti reddettiğiniz için form kapalı.'}</p>
              </Section>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
