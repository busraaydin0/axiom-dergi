import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { ASSIGN_STATUS, STATUS, STATUS_FLOW, responseText, RECOMMENDATION, fmtDate, fmtDateTime } from '../../api/constants';
import { Alert, Empty, Loading, useAction, useFetch } from '../../components/ui';
import { DownloadButton, Versions } from '../../components/Versions';
import { useConfirm } from '../../components/Confirm';

// --- Yazar paneline özgü görsel yardımcılar (ortak bileşenlere dokunulmaz) ---
const TONE = {
  submitted: 'bg-gray-100 text-gray-700',
  editor_review: 'bg-brand-50 text-brand-700',
  reviewer_assigned: 'bg-brand-100 text-brand-700',
  under_review: 'bg-brand-100 text-brand-800',
  revision: 'bg-gold-100 text-gold-700 ring-1 ring-gold-200',
  accepted: 'bg-emerald-50 text-emerald-800',
  rejected: 'bg-accent-600/10 text-accent-600',
  published: 'bg-brand-600 text-white',
};
const Badge = ({ status }) => (
  <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[status] || 'bg-gray-100 text-gray-700'}`}>{STATUS[status]?.label || status}</span>
);
const ATONE = {
  invited: 'bg-gold-100 text-gold-700 ring-1 ring-gold-200',
  accepted: 'bg-brand-100 text-brand-700',
  declined: 'bg-accent-600/10 text-accent-600',
  completed: 'bg-emerald-50 text-emerald-800',
};
const Responses = ({ a }) => (responseText(a) && a.status !== 'published' ? <p className="mt-1 text-xs text-ink-soft">{responseText(a)}</p> : null);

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

export function AuthorList() {
  const { data, loading } = useFetch(() => api.get('/author/articles'), [], { live: true });
  if (loading) return <Loading />;
  const list = data || [];
  const inProcess = list.filter(a => ['submitted', 'editor_review', 'reviewer_assigned', 'under_review'].includes(a.status)).length;
  const stats = [
    ['Toplam makale', list.length],
    ['Süreçte', inProcess],
    ['Revizyon bekleyen', list.filter(a => a.status === 'revision').length],
    ['Yayımlanan', list.filter(a => a.status === 'published').length],
  ];
  return (
    <>
      <Header eyebrow="Yazar paneli" title="Makalelerim" sub="Gönderdiğiniz makalelerin güncel durumu." action={<Link to="/panel/yazar/yeni" className="btn-primary">+ Yeni makale</Link>} />
      {list.length > 0 && (
        <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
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
              <thead className="bg-paper"><tr>{['Başlık', 'Konu', 'Durum', 'Sürüm', 'Güncelleme'].map(h => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gray-100">
                {list.map(a => (
                  <tr key={a.id} className="hover:bg-paper/60">
                    <td className="td max-w-md font-medium"><Link to={`/panel/yazar/${a.id}`} className="font-serif text-base text-brand-600 hover:text-accent-600">{a.title}</Link></td>
                    <td className="td text-ink-soft">{a.category || '—'}</td>
                    <td className="td"><Badge status={a.status} /><Responses a={a} /></td>
                    <td className="td">v{a.version}</td>
                    <td className="td whitespace-nowrap text-ink-soft">{fmtDate(a.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 md:hidden">
            {list.map(a => (
              <li key={a.id} className="card">
                <Link to={`/panel/yazar/${a.id}`} className="font-serif text-lg font-semibold leading-snug text-brand-600">{a.title}</Link>
                <div className="mt-2"><Badge status={a.status} /><Responses a={a} /></div>
                <p className="mt-2 text-xs text-ink-soft">{a.category || '—'} · v{a.version} · {fmtDate(a.updated_at)}</p>
              </li>
            ))}
          </ul>
        </>
      ) : <Empty>Henüz makale göndermediniz.</Empty>}
    </>
  );
}

export function Submit() {
  const nav = useNavigate(); const a = useAction();
  const { data: meta } = useFetch(async () => ({ j: await api.get('/public/journal'), issues: await api.get('/public/target-issues') }));
  const [f, setF] = useState({ title: '', abstract: '', keywords: '', category_id: '', target_issue_id: '', body_text: '' });
  const [file, setFile] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const [confirm, dialog] = useConfirm();
  const submit = async (e) => {
    e.preventDefault();
    if (!(await confirm({ title: 'Makaleyi göndermek istediğinize emin misiniz?', ok: 'Evet, gönder', math: false, body: <p>“{f.title}” editöre gönderilecek. Gönderdikten sonra değiştiremezsiniz.</p> }))) return;
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => v && fd.append(k, v));
    if (file) fd.append('file', file);
    const r = await a.run(() => api.post('/author/articles', fd));
    if (r) nav(`/panel/yazar/${r.id}`);
  };
  const issueOpts = meta?.issues || [];
  return (
    <>
      <Header eyebrow="Yazar paneli" title="Yeni makale gönder" sub="Tüm alanları eksiksiz doldurun. Gönderim sonrası editör incelemesine alınır." />
      {dialog}
      <form onSubmit={submit} className="mx-auto max-w-3xl space-y-6">
        <Alert>{a.error}</Alert>
        <Section title="Makale bilgileri" className="space-y-5">
          <F id="title" label="Başlık"><input id="title" name="title" required className="input" value={f.title} onChange={set('title')} /></F>
          <F id="abstract" label="Özet"><textarea id="abstract" name="abstract" required rows={6} className="input" value={f.abstract} onChange={set('abstract')} /></F>
          <F id="keywords" label="Anahtar kelimeler" hint="Virgülle ayırın"><input id="keywords" name="keywords" required className="input" value={f.keywords} onChange={set('keywords')} /></F>
          <div className="grid gap-5 md:grid-cols-2">
            <F id="category_id" label="Kategori"><select id="category_id" name="category_id" required className="input" value={f.category_id} onChange={set('category_id')}><option value="">Seçin…</option>{meta?.j.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></F>
            <F id="target_issue_id" label="Hedef sayı" hint="Yalnızca tercih; nihai karar editöre aittir">
              <select id="target_issue_id" name="target_issue_id" className="input" value={f.target_issue_id} onChange={set('target_issue_id')}><option value="">Belirtmiyorum</option>
                {issueOpts.map(i => <option key={i.id} value={i.id}>Cilt {i.volume}, Sayı {i.number} ({i.year})</option>)}</select>
            </F>
          </div>
        </Section>
        <Section title="Makale metni" hint="Dosya yükleyin veya metni yapıştırın" className="space-y-5">
          <F id="file" label="Makale dosyası" hint="pdf, doc, docx, odt, txt, md, tex — en fazla 10 MB"><input id="file" name="file" type="file" accept=".pdf,.doc,.docx,.odt,.txt,.md,.tex" onChange={e => setFile(e.target.files[0])} className="input" /></F>
          <F id="body_text" label="veya makale metni" hint="Dosya yüklemediyseniz metni buraya yapıştırın"><textarea id="body_text" name="body_text" rows={8} className="input" value={f.body_text} onChange={set('body_text')} /></F>
        </Section>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Link to="/panel/yazar" className="btn-ghost justify-center">Vazgeç</Link><button className="btn-primary btn-lg" disabled={a.busy}>{a.busy ? 'Gönderiliyor…' : 'Gönder'}</button></div>
      </form>
    </>
  );
}

function Stepper({ status }) {
  const idx = STATUS_FLOW.indexOf(status === 'revision' ? 'under_review' : status === 'rejected' ? 'under_review' : status);
  return (
    <ol className="grid grid-cols-1 gap-2">
      {STATUS_FLOW.map((s, i) => {
        const done = i <= idx && status !== 'rejected';
        const current = i === idx && status !== 'rejected';
        return (
          <li key={s} className={`flex min-w-0 items-center gap-3 rounded-md border px-3 py-2 text-sm ${current ? 'border-gold bg-gold-100/60 font-semibold text-brand-600' : done ? 'border-brand-100 bg-brand-50 text-brand-700' : 'border-gray-200 bg-white text-ink-soft'}`} aria-current={current ? 'step' : undefined}>
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${done ? 'bg-brand-600 text-white' : 'bg-gray-100 text-ink-soft'}`}>{done && !current ? '✓' : i + 1}</span>
            <span className="min-w-0">{STATUS[s].label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function AuthorDetail() {
  const { id } = useParams();
  const { data: a, loading, reload } = useFetch(() => api.get(`/author/articles/${id}`), [id], { live: true });
  const act = useAction();
  const [confirm, dialog] = useConfirm();
  const [rev, setRev] = useState({ response_note: '', body_text: '' });
  const [file, setFile] = useState(null);
  if (loading || !a) return <Loading />;

  const revise = async (e) => {
    e.preventDefault();
    if (!(await confirm({ title: 'Revizyonu göndermek istediğinize emin misiniz?', ok: 'Evet, gönder', math: false, body: <p>Yeni sürüm editöre gönderilecek. Gönderdikten sonra değiştiremezsiniz.</p> }))) return;
    const fd = new FormData();
    Object.entries(rev).forEach(([k, v]) => v && fd.append(k, v));
    if (file) fd.append('file', file);
    if (await act.run(() => api.post(`/author/articles/${id}/revise`, fd), 'Revizyon gönderildi.')) reload();
  };

  return (
    <>
      {dialog}
      <Link to="/panel/yazar" className="text-link text-sm">← Makalelerim</Link>
      <div className="mt-4"><Header eyebrow={a.category || 'Kategorisiz'} title={a.title} sub={`v${a.version} · Gönderim: ${fmtDate(a.submitted_at)}`} action={<Badge status={a.status} />} /></div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Süreç durumu">
            <Stepper status={a.status} />
            {a.status === 'rejected' && <p className="mt-3 rounded-md bg-accent-600/10 px-3 py-2 text-sm text-accent-600">Bu makale reddedilmiştir.</p>}
          </Section>

          {a.invitations.length > 0 && (
            <Section title="Hakem yanıtları" hint="(kimlikler gizli)">
              <ul className="space-y-2">{a.invitations.map(x => (
                <li key={`${x.label}-${x.round}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-paper px-4 py-3 text-sm">
                  <span className="font-medium text-brand-600">{x.label} <span className="text-xs font-normal text-ink-soft">· Tur {x.round}{x.responded_at ? ` · ${fmtDate(x.responded_at)}` : ''}</span></span>
                  <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${ATONE[x.status]}`}>{x.expired ? 'Yanıt vermedi' : x.status === 'invited' ? 'Yanıt bekleniyor' : ASSIGN_STATUS[x.status].label}</span>
                </li>))}</ul>
            </Section>
          )}

          {a.decision_note && ['revision', 'accepted', 'rejected'].includes(a.status) && (
            <section className="card border-l-4 border-l-gold bg-gold-100/40"><h2 className="font-serif text-lg font-semibold text-brand-600">Editör kararı / notu</h2><p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{a.decision_note}</p></section>
          )}

          {a.status === 'revision' && (
            <form onSubmit={revise} className="card space-y-4 border-t-2 border-t-accent-600">
              <h2 className="font-serif text-lg font-semibold text-brand-600">Revizyon yükle</h2>
              <Alert>{act.error}</Alert><Alert type="ok">{act.ok}</Alert>
              <F id="response_note" label="Yanıt notu (hakem/editöre)"><textarea id="response_note" name="response_note" rows={3} className="input" value={rev.response_note} onChange={e => setRev({ ...rev, response_note: e.target.value })} /></F>
              <F id="rev_file" label="Yeni dosya"><input id="rev_file" name="file" type="file" className="input" onChange={e => setFile(e.target.files[0])} /></F>
              <F id="rev_body" label="veya güncellenmiş metin"><textarea id="rev_body" name="body_text" rows={5} className="input" value={rev.body_text} onChange={e => setRev({ ...rev, body_text: e.target.value })} /></F>
              <button className="btn-primary" disabled={act.busy}>{act.busy ? 'Gönderiliyor…' : 'Revizyonu gönder'}</button>
            </form>
          )}

          <Section title="Özet">
            <p className="whitespace-pre-line font-serif text-base leading-[1.8] text-ink">{a.abstract}</p>
            <p className="mt-4 text-xs text-ink-soft">Anahtar kelimeler: {a.keywords}</p>
          </Section>

          {a.reviews.length > 0 && (
            <Section title="Hakem değerlendirmeleri" hint="(çift kör: kimlikler gizli)">
              <div className="space-y-4">{a.reviews.map(r => (
                <div key={`${r.label}-${r.round}`} className="rounded-lg border border-gray-200 bg-paper p-4 text-sm"><p className="font-medium text-brand-600">{r.label} · Öneri: {RECOMMENDATION[r.recommendation]} · Puan: {r.score}/10</p><p className="mt-2 whitespace-pre-line leading-relaxed text-ink-soft">{r.comments_to_author}</p>{r.file_name && <div className="mt-3"><DownloadButton url={`/author/articles/${a.id}/reviews/${r.id}/file`} name={r.file_name} /></div>}</div>
              ))}</div>
            </Section>
          )}
        </div>

        <aside className="space-y-6">
          {a.status === 'published' && (
            <Section title="Yayın bilgisi">
              <p className="text-sm">DOI: <span className="break-all font-mono">{a.doi}</span></p>
              {a.zenodo_url && <p className="mt-1 text-sm">Arşiv: <span className="break-all font-mono">{a.zenodo_url}</span></p>}
              <Link to={`/makaleler/${a.id}`} className="text-link mt-3 inline-block text-sm">Yayın sayfasını gör →</Link>
            </Section>
          )}
          <Section title="Sürümler"><Versions versions={a.versions} base={`/author/articles/${a.id}`} /></Section>
          <Section title="Süreç geçmişi">
            <ul className="space-y-4 border-l border-gray-200 pl-4 text-sm">{a.events.map((e, i) => (
              <li key={i} className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-gold" />
                <p className="text-xs text-ink-soft">{fmtDateTime(e.created_at)}</p>
                <div className="mt-1"><Badge status={e.to_status} /></div>
                {e.note && <p className="mt-1 text-ink-soft">{e.note}</p>}
              </li>
            ))}</ul>
          </Section>
        </aside>
      </div>
    </>
  );
}
