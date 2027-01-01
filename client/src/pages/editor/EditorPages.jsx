import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { ASSIGN_STATUS, RECOMMENDATION, STATUS, fmtDate, fmtDateTime, responseText } from '../../api/constants';
import { Alert, Empty, Loading, useAction, useFetch } from '../../components/ui';
import { Versions } from '../../components/Versions';

// --- Editör paneline özgü görsel yardımcılar (ortak bileşenlere dokunulmaz) ---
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
const ATONE = {
  invited: 'bg-gold-100 text-gold-700 ring-1 ring-gold-200',
  accepted: 'bg-brand-100 text-brand-700',
  declined: 'bg-accent-600/10 text-accent-600',
  completed: 'bg-emerald-50 text-emerald-800',
};
const pill = 'inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium';
const Badge = ({ status }) => <span className={`${pill} ${TONE[status] || 'bg-gray-100 text-gray-700'}`}>{STATUS[status]?.label || status}</span>;
const ABadge = ({ status }) => <span className={`${pill} ${ATONE[status] || 'bg-gray-100 text-gray-700'}`}>{ASSIGN_STATUS[status]?.label || status}</span>;

// Editörün işlem yapması gereken makaleler (yalnızca mevcut durum verisinden türetilir)
const needsAction = (a) => ['submitted', 'editor_review', 'accepted'].includes(a.status) || (a.status === 'under_review' && a.reviews_total > 0 && a.reviews_done === a.reviews_total);
const actionHint = (a) => (a.status === 'submitted' ? 'İncelemeye alın' : a.status === 'editor_review' ? (a.reviews_declined ? 'Hakem daveti reddetti; yeni hakem atayın' : 'Hakem atayın / karar verin') : a.status === 'accepted' ? 'Sayıya ekleyip yayınlayın' : 'Tüm değerlendirmeler tamam');
const reviewerText = (a) => (a.reviews_total ? `${a.reviews_done}/${a.reviews_total} tamam` : '');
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

const ActionTag = ({ children }) => <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-600"><span className="h-1.5 w-1.5 rounded-full bg-accent-600" />{children}</span>;

export function EditorQueue() {
  const [status, setStatus] = useState('');
  const { data, loading } = useFetch(() => api.get(`/editor/articles${status ? `?status=${status}` : ''}`), [status], { live: true });
  const list = data || [];
  const stats = [
    ['İşlem bekleyen', list.filter(needsAction).length],
    ['Yeni gönderim', list.filter(a => a.status === 'submitted').length],
    ['Değerlendirmede', list.filter(a => ['reviewer_assigned', 'under_review'].includes(a.status)).length],
    ['Revizyonda', list.filter(a => a.status === 'revision').length],
  ];
  return (
    <>
      <Header eyebrow="Editör paneli" title="Makale kuyruğu" sub="Gelen gönderimleri inceleyin, hakem atayın ve karar verin."
        action={<div className="w-full sm:w-56"><label htmlFor="status" className="sr-only">Duruma göre filtrele</label><select id="status" name="status" className="input" value={status} onChange={e => setStatus(e.target.value)}><option value="">Tüm durumlar</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>} />
      {loading ? <Loading /> : list.length ? (
        <>
          {!status && (
            <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {stats.map(([k, v], i) => (
                <div key={k} className={`card p-4 ${i === 0 && v > 0 ? 'border-t-2 border-t-accent-600' : 'border-t-2 border-t-gold'}`}>
                  <dd className="font-serif text-2xl font-semibold text-brand-600">{v}</dd>
                  <dt className="mt-0.5 text-xs text-ink-soft">{k}</dt>
                </div>
              ))}
            </dl>
          )}
          <div className="hidden overflow-hidden rounded-lg border border-gray-200 bg-white shadow-soft md:block">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-paper"><tr>{['Başlık', 'Yazar', 'Durum', 'Hakem', 'Güncelleme'].map(h => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-gray-100">
                {list.map(a => (
                  <tr key={a.id} className={`hover:bg-paper/60 ${needsAction(a) ? 'bg-gold-100/30' : ''}`}>
                    <td className={`td max-w-md border-l-2 font-medium ${needsAction(a) ? 'border-l-accent-600' : 'border-l-transparent'}`}>
                      <Link to={`/panel/editor/${a.id}`} className="font-serif text-base text-brand-600 hover:text-accent-600">{a.title}</Link>
                      {needsAction(a) && <div className="mt-1"><Link to={`/panel/editor/${a.id}`} className="hover:underline"><ActionTag>{actionHint(a)}</ActionTag></Link></div>}
                    </td>
                    <td className="td text-ink-soft">{a.author_name}</td>
                    <td className="td"><Badge status={a.status} /><Responses a={a} /></td>
                    <td className="td whitespace-nowrap text-ink-soft">{reviewerText(a) || '—'}</td>
                    <td className="td whitespace-nowrap text-ink-soft">{fmtDate(a.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 md:hidden">
            {list.map(a => (
              <li key={a.id} className={`card ${needsAction(a) ? 'border-l-4 border-l-accent-600' : ''}`}>
                <Link to={`/panel/editor/${a.id}`} className="font-serif text-lg font-semibold leading-snug text-brand-600">{a.title}</Link>
                <p className="mt-1 text-sm text-ink-soft">{a.author_name}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2"><Badge status={a.status} />{needsAction(a) && <ActionTag>{actionHint(a)}</ActionTag>}</div><Responses a={a} />
                <p className="mt-2 text-xs text-ink-soft">{reviewerText(a) ? `Hakem: ${reviewerText(a)} · ` : ''}{fmtDate(a.updated_at)}</p>
              </li>
            ))}
          </ul>
        </>
      ) : <Empty>Bu filtrede makale yok.</Empty>}
    </>
  );
}

export function EditorDetail() {
  const { id } = useParams();
  const { data: a, loading, error, reload } = useFetch(() => api.get(`/editor/articles/${id}`), [id], { live: true });
  const { data: reviewers } = useFetch(() => api.get(`/editor/reviewers?article_id=${id}`), [id, a?.status, a?.assignments?.length]);
  const { data: issues } = useFetch(() => api.get('/editor/issues'));
  const act = useAction();
  const [rid, setRid] = useState(''); const [due, setDue] = useState('');
  const [note, setNote] = useState(''); const [issueId, setIssueId] = useState(''); const [pages, setPages] = useState('');
  if (error && !a) return <Empty>{error}</Empty>;
  if (loading || !a) return <Loading />;
  const doIt = async (fn, msg) => { if (await act.run(fn, msg)) reload(); };
  const canAssign = ['editor_review', 'reviewer_assigned', 'under_review'].includes(a.status);
  const canDecide = ['editor_review', 'under_review'].includes(a.status);
  const assignedIds = a.assignments.filter(x => x.round === a.version).map(x => x.reviewer_id);
  const needReviewer = a.status === 'editor_review';
  const declined = a.assignments.filter(x => x.round === a.version && x.status === 'declined').map(x => x.reviewer_name);
  const reviewed = a.assignments.some(x => x.status === 'completed');
  const hasAction = a.status === 'submitted' || canAssign || a.status === 'accepted';

  return (
    <>
      <Link to="/panel/editor" className="text-link text-sm">← Kuyruk</Link>
      <div className="mt-4"><Header eyebrow={a.category || 'Kategorisiz'} title={a.title} sub={`${a.author_name} (${a.author_affiliation || '—'}) · v${a.version}`} action={<Badge status={a.status} />} /></div>
      <Alert>{act.error}</Alert><Alert type="ok">{act.ok}</Alert>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Sağ sütun mobilde üstte: bekleyen işlem önce görünür */}
        <aside className="space-y-6 lg:order-2">
          {a.status === 'submitted' && (
            <section className="card border-l-4 border-l-accent-600 bg-gold-100/40">
              <h2 className="font-serif text-lg font-semibold text-brand-600">İşlem gerekli</h2>
              <p className="mt-2 text-sm leading-relaxed">Yeni gönderim. Editör incelemesini başlatın.</p>
              <button className="btn-primary mt-4 w-full" disabled={act.busy} onClick={() => doIt(() => api.post(`/editor/articles/${id}/start-review`, {}), 'Editör incelemesi başladı.')}>İncelemeye al</button>
            </section>
          )}

          {canAssign && (
            <section className={`card space-y-4 ${needReviewer ? 'border-l-4 border-l-accent-600 bg-gold-100/40' : 'border-t-2 border-t-gold'}`}>
              <h2 className="font-serif text-lg font-semibold text-brand-600">{needReviewer ? (declined.length ? 'Yeni hakem atayın' : 'Hakem atayın') : 'Ek hakem ata'}</h2>
              {needReviewer && declined.length > 0 && <p className="text-sm leading-relaxed"><b>{declined.join(', ')}</b> daveti reddetti. Makaleyi başka bir hakeme gönderin.</p>}
              <div><label htmlFor="reviewer_id" className="label">Hakem</label><select id="reviewer_id" name="reviewer_id" className="input" value={rid} onChange={e => setRid(e.target.value)}><option value="">Hakem seçin…</option>
                {reviewers?.filter(r => !assignedIds.includes(r.id)).map(r => <option key={r.id} value={r.id}>{r.full_name} — {r.expertise || 'uzmanlık yok'}{r.match ? ` ★${r.match}` : ''} (açık: {r.open_load})</option>)}</select></div>
              <div><label htmlFor="due_date" className="label">Son tarih</label><input id="due_date" name="due_date" type="date" className="input" value={due} onChange={e => setDue(e.target.value)} /><p className="mt-1 text-xs text-ink-soft">Boş bırakılırsa 21 gün verilir.</p></div>
              <button className="btn-primary w-full" disabled={!rid || act.busy} onClick={() => doIt(async () => { const r = await api.post(`/editor/articles/${id}/assign`, { reviewer_id: Number(rid), due_date: due || undefined }); setRid(''); setDue(''); return r; }, 'Hakem atandı ve davet maili simüle edildi.')}>Hakeme gönder</button>
              {needReviewer && declined.length > 0 && (
                <div className="space-y-2 border-t border-gray-200 pt-4">
                  {a.decline_notified ? <p className="text-sm text-ink-soft">✓ Hakem reddi yazara bildirildi.</p> : (
                    <>
                      <p className="text-xs text-ink-soft">Yazara, hakem adı verilmeden davetin reddedildiği bildirilir.</p>
                      <button className="btn-ghost w-full justify-center" disabled={act.busy} onClick={() => doIt(() => api.post(`/editor/articles/${id}/notify-decline`), 'Hakem reddi yazara bildirildi.')}>Reddi yazara bildir</button>
                    </>
                  )}
                </div>
              )}
            </section>
          )}

          {canDecide && (
            <section className="card space-y-4 border-t-2 border-t-accent-600">
              <h2 className="font-serif text-lg font-semibold text-brand-600">Karar ver</h2>
              <div>
                <label htmlFor="note" className="label">Yazara not</label>
                <textarea id="note" name="note" rows={4} className="input" value={note} onChange={e => setNote(e.target.value)} />
                <p className="mt-1 text-xs text-ink-soft">Red ve revizyon için zorunlu</p>
              </div>
              <div className="grid gap-2">
                <button className="btn-primary" disabled={act.busy || !reviewed} onClick={() => doIt(() => api.post(`/editor/articles/${id}/decision`, { decision: 'accept', note }), 'Makale kabul edildi.')}>Kabul</button>
                {!reviewed && <p className="text-xs text-ink-soft">Kabul için en az bir tamamlanmış hakem değerlendirmesi gerekir.</p>}
                <button className="btn-ghost justify-center" disabled={act.busy} onClick={() => doIt(() => api.post(`/editor/articles/${id}/decision`, { decision: 'revision', note }), 'Revizyon istendi.')}>Revizyon iste</button>
                <button className="btn-danger" disabled={act.busy} onClick={() => doIt(() => api.post(`/editor/articles/${id}/decision`, { decision: 'reject', note }), 'Makale reddedildi.')}>Reddet</button>
              </div>
            </section>
          )}

          {a.status === 'accepted' && (
            <section className="card space-y-4 border-t-2 border-t-gold">
              <h2 className="font-serif text-lg font-semibold text-brand-600">Sayıya dahil et ve yayınla</h2>
              <p className="text-sm leading-relaxed text-ink-soft">Yayınlama; Crossref (simüle) ile DOI üretir, Zenodo (simüle) ile arşiv kaydı oluşturur ve yazara bilgi maili gönderir.</p>
              <div>
                <label htmlFor="issue_id" className="label">Sayı</label>
                <select id="issue_id" name="issue_id" className="input" value={issueId} onChange={e => setIssueId(e.target.value)}><option value="">Sayı seçin…</option>{issues?.map(i => <option key={i.id} value={i.id}>Cilt {i.volume}, Sayı {i.number} ({i.year}) {i.status === 'published' ? '' : '— planlanan'}</option>)}</select>
              </div>
              <div>
                <label htmlFor="pages" className="label">Sayfa aralığı</label>
                <input id="pages" name="pages" className="input" placeholder="Sayfa (örn. 1-12)" value={pages} onChange={e => setPages(e.target.value)} />
              </div>
              <button className="btn-primary w-full" disabled={!issueId || act.busy} onClick={() => doIt(() => api.post(`/editor/articles/${id}/publish`, { issue_id: Number(issueId), pages }), 'Makale yayımlandı.')}>Yayınla</button>
            </section>
          )}

          {a.status === 'published' && (
            <Section title="Yayın bilgisi">
              <p className="text-sm">DOI: <span className="break-all font-mono">{a.doi}</span></p>
              <p className="mt-1 text-sm">Zenodo: <span className="break-all font-mono">{a.zenodo_url}</span></p>
            </Section>
          )}

          {!hasAction && a.status !== 'published' && (
            <Section title="İşlemler"><p className="text-sm text-ink-soft">Bu durumda editör işlemi yok.</p></Section>
          )}
        </aside>

        <div className="space-y-6 lg:order-1 lg:col-span-2">
          <Section title="Özet">
            <p className="whitespace-pre-line font-serif text-base leading-[1.8] text-ink">{a.abstract}</p>
            <p className="mt-4 text-xs text-ink-soft">Anahtar kelimeler: {a.keywords}</p>
            {a.body_text && <pre className="mt-4 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-gray-200 bg-paper p-3 font-sans text-sm leading-relaxed">{a.body_text}</pre>}
          </Section>

          <Section title="Sürümler"><Versions versions={a.versions} base={`/editor/articles/${a.id}`} /></Section>

          <Section title="Hakemler">
            {a.assignments.length ? (
              <div className="space-y-3">{a.assignments.map(x => (
                <div key={x.id} className="rounded-lg border border-gray-200 bg-paper p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium text-brand-600">{x.reviewer_name} <span className="text-xs font-normal text-ink-soft">· Tur {x.round} · Son: {fmtDate(x.due_date)}</span></p><ABadge status={x.status} /></div>
                  {x.status === 'completed' && <div className="mt-3 space-y-2 border-t border-gray-200 pt-3"><p>Öneri: <b>{RECOMMENDATION[x.recommendation]}</b> · Puan: <b>{x.score}/10</b></p><p className="whitespace-pre-line leading-relaxed text-ink-soft"><b>Yazara:</b> {x.comments_to_author}</p>{x.comments_to_editor && <p className="whitespace-pre-line leading-relaxed text-ink-soft"><b>Editöre gizli:</b> {x.comments_to_editor}</p>}</div>}
                </div>))}</div>
            ) : <p className="text-sm text-ink-soft">Henüz hakem atanmadı.</p>}
          </Section>

          <Section title="Süreç geçmişi">
            <ul className="space-y-4 border-l border-gray-200 pl-4 text-sm">{a.events.map(e => (
              <li key={e.id} className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-gold" />
                <p className="text-xs text-ink-soft">{fmtDateTime(e.created_at)}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2"><Badge status={e.to_status} /><span className="text-ink-soft">{e.internal_note || e.note} {e.actor_name && `— ${e.actor_name}`}</span></div>
              </li>))}</ul>
          </Section>
        </div>
      </div>
    </>
  );
}

export function EditorIssues() {
  const { data, loading, reload } = useFetch(() => api.get('/editor/issues'));
  const act = useAction();
  const [f, setF] = useState({ volume: '', number: '', year: new Date().getFullYear(), title: '' });
  const create = async (e) => { e.preventDefault(); if (await act.run(() => api.post('/editor/issues', { ...f, volume: +f.volume, number: +f.number, year: +f.year }), 'Sayı oluşturuldu.')) { setF({ ...f, volume: '', number: '', title: '' }); reload(); } };
  if (loading) return <Loading />;
  const publish = async (i) => { if (await act.run(() => api.post(`/editor/issues/${i.id}/publish`), 'Sayı yayına alındı.')) reload(); };
  const state = (i) => <span className={`${pill} ${i.status === 'published' ? 'bg-brand-600 text-white' : 'bg-gold-100 text-gold-700 ring-1 ring-gold-200'}`}>{i.status === 'published' ? 'Yayında' : 'Planlanan'}</span>;
  return (
    <>
      <Header eyebrow="Editör paneli" title="Sayılar ve yayın" sub="Sayı oluşturun ve yayına açın. Makaleler, kabul sonrası makale sayfasından sayıya eklenir." />
      <div className="space-y-6">
        <Alert>{act.error}</Alert><Alert type="ok">{act.ok}</Alert>
        <div className="hidden overflow-hidden rounded-lg border border-gray-200 bg-white shadow-soft md:block">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-paper"><tr>{['Cilt / Sayı', 'Yıl', 'Başlık', 'Durum', 'Makale', ''].map((h, k) => <th key={k} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-100">
              {data.map(i => (
                <tr key={i.id} className="hover:bg-paper/60"><td className="td font-serif text-base font-semibold text-brand-600">Cilt {i.volume}, Sayı {i.number}</td><td className="td">{i.year}</td><td className="td text-ink-soft">{i.title}</td>
                  <td className="td">{state(i)}</td>
                  <td className="td">{i.article_count}</td>
                  <td className="td text-right">{i.status !== 'published' && <button className="btn-ghost px-3 py-1 text-xs" onClick={() => publish(i)}>Sayıyı yayına al</button>}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="space-y-3 md:hidden">
          {data.map(i => (
            <li key={i.id} className="card">
              <p className="font-serif text-lg font-semibold text-brand-600">Cilt {i.volume}, Sayı {i.number} <span className="text-sm font-normal text-ink-soft">({i.year})</span></p>
              {i.title && <p className="mt-1 text-sm text-ink-soft">{i.title}</p>}
              <div className="mt-2 flex items-center gap-3">{state(i)}<span className="text-xs text-ink-soft">{i.article_count} makale</span></div>
              {i.status !== 'published' && <button className="btn-ghost mt-3 px-3 py-1 text-xs" onClick={() => publish(i)}>Sayıyı yayına al</button>}
            </li>
          ))}
        </ul>
        <form onSubmit={create} className="card">
          <h2 className="font-serif text-lg font-semibold text-brand-600">Yeni sayı ekle</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input required type="number" name="volume" aria-label="Cilt" placeholder="Cilt" className="input" value={f.volume} onChange={e => setF({ ...f, volume: e.target.value })} />
            <input required type="number" name="number" aria-label="Sayı" placeholder="Sayı" className="input" value={f.number} onChange={e => setF({ ...f, number: e.target.value })} />
            <input required type="number" name="year" aria-label="Yıl" placeholder="Yıl" className="input" value={f.year} onChange={e => setF({ ...f, year: e.target.value })} />
            <input name="title" aria-label="Başlık" placeholder="Başlık (ops.)" className="input" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
            <button className="btn-primary">Sayı ekle</button>
          </div>
        </form>
      </div>
    </>
  );
}
