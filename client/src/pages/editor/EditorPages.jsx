import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { ASSIGN_STATUS, RECOMMENDATION, STATUS, fmtDate, fmtDateTime } from '../../api/constants';
import { Alert, Empty, Loading, useAction, useFetch } from '../../components/ui';
import { DownloadButton, Versions } from '../../components/Versions';
import { useConfirm } from '../../components/Confirm';
import { ReviewerPicker } from './ReviewerPicker';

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
const ABadge = ({ status, expired }) => <span className={`${pill} ${ATONE[status] || 'bg-gray-100 text-gray-700'}`}>{expired ? 'Yanıt vermedi' : ASSIGN_STATUS[status]?.label || status}</span>;

// Editörün işlem yapması gereken makaleler (yalnızca mevcut durum verisinden türetilir)
const needsAction = (a) => ['submitted', 'editor_review', 'accepted'].includes(a.status) || (a.status === 'under_review' && a.reviews_total > 0 && a.reviews_done === a.reviews_total);
const actionHint = (a) => (a.status === 'submitted' ? 'İncelemeye alın' : a.status === 'editor_review' ? (a.reviews_declined ? 'Hakem daveti reddetti; yeni hakem atayın' : 'Hakem atayın / karar verin') : a.status === 'accepted' ? 'Sayıya ekleyip yayınlayın' : 'Tüm değerlendirmeler tamam');
// Bu turdaki davetlerin dökümü: kaç hakeme gönderildi, kaçı ne yanıt verdi
const Counts = ({ a }) => (a.reviews_sent ? (
  <p className="text-xs text-ink-soft"><b className="text-ink">{a.reviews_sent} hakeme gönderildi</b>{[
    [a.reviews_accepted, 'kabul etti'], [a.reviews_waiting, 'bekliyor'], [a.reviews_declined, 'reddetti'], [a.reviews_expired, 'yanıt vermedi'], [a.reviews_completed, 'değerlendirdi'],
  ].filter(([n]) => n).map(([n, t]) => ` · ${n} ${t}`).join('')}</p>
) : null);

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

const VIEWS = {
  action: ['İşlem bekleyen', needsAction],
  submitted: ['Yeni gönderim', a => a.status === 'submitted'],
  reviewing: ['Hakem sürecinde', a => ['reviewer_assigned', 'under_review'].includes(a.status)],
  revision: ['Revizyonda', a => a.status === 'revision'],
};

export function EditorQueue() {
  const nav = useNavigate(); const act = useAction();
  const [view, setView] = useState(''); const [q, setQ] = useState('');
  const { data, loading, reload } = useFetch(() => api.get('/editor/articles'), [], { live: true });
  const everything = data || [];
  const fresh = everything.filter(VIEWS.submitted[1]).sort((a, b) => b.submitted_at.localeCompare(a.submitted_at) || b.id - a.id);
  const text = q.trim().toLocaleLowerCase('tr');
  const list = everything.filter(a => (!view || (VIEWS[view] ? VIEWS[view][1](a) : a.status === view))
    && (!text || `${a.title} ${a.author_name}`.toLocaleLowerCase('tr').includes(text)));
  const start = async (a) => { if (await act.run(() => api.post(`/editor/articles/${a.id}/start-review`, {}))) nav(`/panel/editor/${a.id}`); else reload(); };
  return (
    <>
      <Header eyebrow="Editör paneli" title="Makale kuyruğu" sub="Gelen gönderimleri inceleyin, hakem atayın ve karar verin." />
      <Alert>{act.error}</Alert>
      {loading && !data ? <Loading /> : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Object.entries(VIEWS).map(([k, [label, fn]], i) => {
              const v = everything.filter(fn).length;
              return (
                <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(view === k ? '' : k)}
                  className={`card card-hover border-t-2 p-4 text-left ${i === 0 && v > 0 ? 'border-t-accent-600' : 'border-t-gold'} ${view === k ? 'ring-2 ring-brand-600' : ''}`}>
                  <span className="block font-serif text-2xl font-semibold text-brand-600">{v}</span>
                  <span className="mt-0.5 block text-xs text-ink-soft">{label}</span>
                </button>
              );
            })}
          </div>

          <section className="card mb-6 border-l-4 border-l-accent-600">
            <h2 className="font-serif text-lg font-semibold text-brand-600">Yeni gelenler</h2>
            {fresh.length ? (
              <ul className="mt-3 divide-y divide-gray-200">{fresh.map(a => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1 basis-64">
                    <Link to={`/panel/editor/${a.id}`} className="font-serif text-base font-semibold text-brand-600 hover:text-accent-600">{a.title}</Link>
                    <p className="mt-0.5 text-xs text-ink-soft">{a.author_name} · {a.category || 'Kategorisiz'} · {a.version > 1 ? `Revizyon (v${a.version}) · ${fmtDateTime(a.updated_at)}` : fmtDateTime(a.submitted_at)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/panel/editor/${a.id}#karar`} className="btn-ghost text-xs">Reddet</Link>
                    <button className="btn-primary text-xs" disabled={act.busy} onClick={() => start(a)}>İncele ve hakeme gönder</button>
                  </div>
                </li>))}</ul>
            ) : <p className="mt-2 text-sm text-ink-soft">Yeni gönderim yok.</p>}
          </section>

          <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_14rem]">
            <div><label htmlFor="q" className="sr-only">Makale veya yazar ara</label><input id="q" type="search" className="input" placeholder="Makale veya yazar ara…" value={q} onChange={e => setQ(e.target.value)} /></div>
            <div><label htmlFor="status" className="sr-only">Duruma göre filtrele</label><select id="status" name="status" className="input" value={view} onChange={e => setView(e.target.value)}>
              <option value="">Tüm makaleler</option>
              {Object.entries(VIEWS).filter(([k]) => !STATUS[k]).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
          </div>
          {list.length ? (<>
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
                    <td className="td"><Badge status={a.status} /></td>
                    <td className="td min-w-[11rem] text-ink-soft">{a.reviews_sent ? <Counts a={a} /> : '—'}</td>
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
                <div className="mt-2 flex flex-wrap items-center gap-2"><Badge status={a.status} />{needsAction(a) && <ActionTag>{actionHint(a)}</ActionTag>}</div><div className="mt-2"><Counts a={a} /></div>
                <p className="mt-2 text-xs text-ink-soft">{fmtDate(a.updated_at)}</p>
              </li>
            ))}
          </ul>
          </>) : <Empty>Bu filtrede makale yok.</Empty>}
        </>
      )}
    </>
  );
}

export function EditorDetail() {
  const { id } = useParams();
  const { data: a, loading, error, reload } = useFetch(() => api.get(`/editor/articles/${id}`), [id], { live: true });
  const { data: reviewers } = useFetch(() => api.get(`/editor/reviewers?article_id=${id}`), [id, a?.status, a?.assignments?.length]);
  const { data: issues } = useFetch(() => api.get('/editor/issues'));
  const { data: opts } = useFetch(() => api.get('/editor/options'));
  const act = useAction();
  const [confirm, dialog] = useConfirm();
  const [notify, setNotify] = useState({}); // yazara bildir seçimleri; dokunulmadıysa şablonun otomatik ayarı geçerli
  const [mail, setMail] = useState({ template_key: '', to: 'author' });
  const { hash } = useLocation();
  const ready = !!a;
  useEffect(() => { if (ready && hash) document.querySelector(hash)?.scrollIntoView(); }, [ready, hash]);
  const [rids, setRids] = useState([]); const [due, setDue] = useState('');
  const [note, setNote] = useState(''); const [issueId, setIssueId] = useState(''); const [pages, setPages] = useState('');
  if (error && !a) return <Empty>{error}</Empty>;
  if (loading || !a) return <Loading />;
  const doIt = async (fn, msg) => { if (await act.run(fn, msg)) reload(); };
  const canAssign = ['editor_review', 'reviewer_assigned', 'under_review'].includes(a.status);
  const canDecide = ['editor_review', 'under_review'].includes(a.status);
  const canReject = canDecide || ['submitted', 'reviewer_assigned'].includes(a.status);
  const assignedIds = a.assignments.filter(x => x.round === a.version).map(x => x.reviewer_id);
  const needReviewer = a.status === 'editor_review';
  const declined = a.assignments.filter(x => x.round === a.version && x.status === 'declined');
  const names = (l) => l.map(x => x.reviewer_name).join(', ');
  const refused = declined.filter(x => !x.expired_at), silent = declined.filter(x => x.expired_at);
  const now = a.assignments.filter(x => x.round === a.version);
  const counts = [['Gönderilen', now.length], ['Kabul eden', now.filter(x => ['accepted', 'completed'].includes(x.status)).length], ['Bekleyen', now.filter(x => x.status === 'invited').length],
    ['Reddeden', refused.length], ['Yanıt vermeyen', silent.length], ['Değerlendiren', now.filter(x => x.status === 'completed').length]];
  const reviewed = a.assignments.some(x => x.status === 'completed');
  const hasAction = a.status === 'submitted' || canAssign || a.status === 'accepted';
  const wants = (key) => notify[key] ?? opts?.auto[key] ?? true;
  const decisionMail = (d) => notify.decision ?? opts?.auto[`decision_${d}`] ?? true;
  const notifyBox = (key, label = 'Yazara mail ile bildir', on = wants(key)) => (
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-brand-600" checked={on} onChange={e => setNotify({ ...notify, [key]: e.target.checked })} /> {label}</label>
  );
  const mailLine = (key) => <p>{wants(key) ? 'Yazara mail gidecek.' : 'Yazara mail gitmeyecek.'}</p>;

  const invite = async () => {
    const chosen = (reviewers || []).filter(x => rids.includes(x.id));
    if (!(await confirm({
      title: 'Hakeme göndermek istediğinize emin misiniz?', ok: 'Evet, gönder',
      body: <><p><b>{chosen.map(x => x.full_name).join(', ')}</b> {chosen.length > 1 ? `olmak üzere ${chosen.length} hakeme` : 'adlı hakeme'} davet gönderilecek. Gönderildikten sonra geri alınamaz.</p>{mailLine('sent_to_reviewers_author')}</>,
    }))) return;
    doIt(async () => {
      const res = await api.post(`/editor/articles/${id}/assign`, { reviewer_ids: rids, due_date: due || undefined, notify_author: wants('sent_to_reviewers_author') });
      setRids([]); setDue(''); return res;
    }, `${chosen.length} hakeme davet gönderildi.`);
  };
  const DECISION = {
    accept: ['Makaleyi kabul etmek istediğinize emin misiniz?', 'Evet, kabul et', 'Makale kabul edildi.'],
    revision: ['Revizyon istemek istediğinize emin misiniz?', 'Evet, revizyon iste', 'Revizyon istendi.'],
    reject: ['Makaleyi reddetmek istediğinize emin misiniz?', 'Evet, reddet', 'Makale reddedildi.'],
  };
  const decide = async (decision) => {
    const [title, yes, done] = DECISION[decision];
    if (decision !== 'accept' && !note.trim()) { act.setOk(''); act.setError('Red ve revizyon için önce yazara not yazın veya hazır gerekçe seçin.'); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (!(await confirm({ title, ok: yes, danger: decision === 'reject', body: <><p>“{a.title}” için bu karar geri alınamaz.</p><p>{decisionMail(decision) ? 'Karar yazara mail ile de bildirilecek.' : 'Yazar kararı yalnızca panelinde görecek, mail gitmeyecek.'}</p></> }))) return;
    doIt(async () => { const res = await api.post(`/editor/articles/${id}/decision`, { decision, note, notify_author: decisionMail(decision) }); setNote(''); return res; }, done);
  };
  const publish = async () => {
    if (!(await confirm({ title: 'Makaleyi yayınlamak istediğinize emin misiniz?', ok: 'Evet, yayınla', body: <><p>Makale herkese açılacak ve DOI alacak. Bu işlem geri alınamaz.</p>{mailLine('article_published')}</> }))) return;
    doIt(() => api.post(`/editor/articles/${id}/publish`, { issue_id: Number(issueId), pages, notify_author: wants('article_published') }), 'Makale yayımlandı.');
  };
  const sendMail = async () => {
    const t = opts.templates.find(x => x.key === mail.template_key);
    const to = mail.to === 'author' ? a.author_name : a.assignments.find(x => String(x.id) === mail.to)?.reviewer_name;
    if (!(await confirm({ title: 'Maili göndermek istediğinize emin misiniz?', ok: 'Evet, gönder', body: <p>“{t.name}” şablonu <b>{to}</b> adlı kişiye gönderilecek.</p> }))) return;
    doIt(() => api.post(`/editor/articles/${id}/mail`, mail), 'Mail gönderildi.');
  };

  return (
    <>
      <Link to="/panel/editor" className="text-link text-sm">← Kuyruk</Link>
      <div className="mt-4"><Header eyebrow={a.category || 'Kategorisiz'} title={a.title} sub={`${a.author_name} (${a.author_affiliation || '—'}) · v${a.version}`} action={<Badge status={a.status} />} /></div>
      {dialog}
      <Alert>{act.error}</Alert><Alert type="ok">{act.ok}</Alert>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Sağ sütun mobilde üstte: bekleyen işlem önce görünür */}
        <aside className="space-y-6 lg:order-2">
          {a.status === 'submitted' && (
            <section className="card border-l-4 border-l-accent-600 bg-gold-100/40">
              <h2 className="font-serif text-lg font-semibold text-brand-600">İşlem gerekli</h2>
              <p className="mt-2 text-sm leading-relaxed">Yeni gönderim. Editör incelemesini başlatın.</p>
              <div className="mt-3">{notifyBox('review_started_author')}</div>
              <button className="btn-primary mt-4 w-full" disabled={act.busy} onClick={() => doIt(() => api.post(`/editor/articles/${id}/start-review`, { notify_author: wants('review_started_author') }), 'Editör incelemesi başladı.')}>İncelemeye al</button>
            </section>
          )}

          {canAssign && (
            <section id="hakem" className={`card space-y-4 ${needReviewer ? 'border-l-4 border-l-accent-600 bg-gold-100/40' : 'border-t-2 border-t-gold'}`}>
              <h2 className="font-serif text-lg font-semibold text-brand-600">{needReviewer ? (declined.length ? 'Yeni hakem atayın' : 'Hakem atayın') : 'Ek hakem ata'}</h2>
              {needReviewer && declined.length > 0 && <p className="text-sm leading-relaxed">{refused.length > 0 && <><b>{names(refused)}</b> daveti reddetti. </>}{silent.length > 0 && <><b>{names(silent)}</b> süresinde yanıt vermedi. </>}Makaleyi başka bir hakeme gönderin.</p>}
              <ReviewerPicker reviewers={(reviewers || []).filter(x => !assignedIds.includes(x.id))} value={rids} onChange={setRids} />
              <div><label htmlFor="due_date" className="label">Değerlendirme için son tarih</label><input id="due_date" name="due_date" type="date" className="input" value={due} onChange={e => setDue(e.target.value)} /><p className="mt-1 text-xs text-ink-soft">Boş bırakılırsa 21 gün verilir.{opts && ` Davete ${opts.remind_days} günde yanıt gelmezse hatırlatma gider, ${opts.expire_days} gün sonra davet kapanır.`}</p></div>
              {notifyBox('sent_to_reviewers_author')}
              <button className="btn-primary w-full" disabled={!rids.length || act.busy} onClick={invite}>{rids.length > 1 ? `${rids.length} hakeme gönder` : 'Hakeme gönder'}</button>
              {needReviewer && refused.length > 0 && (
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

          {canReject && (
            <section id="karar" className="card space-y-4 border-t-2 border-t-accent-600">
              <h2 className="font-serif text-lg font-semibold text-brand-600">{canDecide ? 'Karar ver' : 'Doğrudan reddet'}</h2>
              {opts?.reject_reasons.length > 0 && (
                <div>
                  <label htmlFor="reason" className="label">Hazır red gerekçesi</label>
                  <select id="reason" className="input" value="" onChange={e => { const x = opts.reject_reasons[Number(e.target.value)]; setNote(note.trim() ? `${note.trim()}\n${x.text}` : x.text); }}>
                    <option value="" disabled>Gerekçe seçin, nota eklensin…</option>
                    {opts.reject_reasons.map((x, i) => <option key={i} value={i}>{x.label}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="note" className="label">Yazara not</label>
                <textarea id="note" name="note" rows={5} className="input" value={note} onChange={e => setNote(e.target.value)} />
                <p className="mt-1 text-xs text-ink-soft">{canDecide ? 'Red ve revizyon için zorunlu' : 'Zorunlu'}</p>
              </div>
              {notifyBox('decision', 'Kararı yazara mail ile bildir', (canDecide ? ['accept', 'revision', 'reject'] : ['reject']).every(decisionMail))}
              <div className="grid gap-2">
                {canDecide && <>
                  <button className="btn-primary" disabled={act.busy || !reviewed} onClick={() => decide('accept')}>Kabul</button>
                  {!reviewed && <p className="text-xs text-ink-soft">Kabul için en az bir tamamlanmış hakem değerlendirmesi gerekir.</p>}
                  <button className="btn-ghost justify-center" disabled={act.busy} onClick={() => decide('revision')}>Revizyon iste</button>
                </>}
                <button className="btn-danger" disabled={act.busy} onClick={() => decide('reject')}>Reddet</button>
              </div>
            </section>
          )}

          {a.status === 'accepted' && (
            <section className="card space-y-4 border-t-2 border-t-gold">
              <h2 className="font-serif text-lg font-semibold text-brand-600">Sayıya dahil et ve yayınla</h2>
              <p className="text-sm leading-relaxed text-ink-soft">Yayınlama; Crossref (simüle) ile DOI üretir, Zenodo (simüle) ile arşiv kaydı oluşturur.</p>
              <div>
                <label htmlFor="issue_id" className="label">Sayı</label>
                <select id="issue_id" name="issue_id" className="input" value={issueId} onChange={e => setIssueId(e.target.value)}><option value="">Sayı seçin…</option>{issues?.map(i => <option key={i.id} value={i.id}>Cilt {i.volume}, Sayı {i.number} ({i.year}) {i.status === 'published' ? '' : '— planlanan'}</option>)}</select>
              </div>
              <div>
                <label htmlFor="pages" className="label">Sayfa aralığı</label>
                <input id="pages" name="pages" className="input" placeholder="Sayfa (örn. 1-12)" value={pages} onChange={e => setPages(e.target.value)} />
              </div>
              {notifyBox('article_published')}
              <button className="btn-primary w-full" disabled={!issueId || act.busy} onClick={publish}>Yayınla</button>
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
          {opts?.templates.length > 0 && (
            <Section title="Şablonla mail gönder" className="space-y-3">
              <div className="space-y-3">
                <div><label htmlFor="mail_t" className="label">Şablon</label><select id="mail_t" className="input" value={mail.template_key} onChange={e => setMail({ ...mail, template_key: e.target.value })}><option value="">Şablon seçin…</option>{opts.templates.map(t => <option key={t.key} value={t.key}>{t.name}</option>)}</select></div>
                <div><label htmlFor="mail_to" className="label">Alıcı</label><select id="mail_to" className="input" value={mail.to} onChange={e => setMail({ ...mail, to: e.target.value })}><option value="author">Yazar: {a.author_name}</option>{a.assignments.map(x => <option key={x.id} value={x.id}>Hakem: {x.reviewer_name} (tur {x.round})</option>)}</select></div>
                <button className="btn-ghost w-full justify-center" disabled={!mail.template_key || act.busy} onClick={sendMail}>Gönder</button>
              </div>
            </Section>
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
            {now.length > 0 && (
              <dl className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-6">{counts.map(([k, v]) => (
                <div key={k} className="rounded-md border border-gray-200 bg-paper px-2 py-2 text-center"><dd className="font-serif text-xl font-semibold text-brand-600">{v}</dd><dt className="text-[11px] leading-tight text-ink-soft">{k}</dt></div>))}</dl>
            )}
            {a.assignments.length ? (
              <div className="space-y-3">{a.assignments.map(x => (
                <div key={x.id} className="rounded-lg border border-gray-200 bg-paper p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium text-brand-600">{x.reviewer_name} <span className="text-xs font-normal text-ink-soft">· Tur {x.round} · Son: {fmtDate(x.due_date)}</span></p><ABadge status={x.status} expired={!!x.expired_at} /></div>
                  {x.status === 'invited' && <p className="mt-1 text-xs text-ink-soft">Davet: {fmtDate(x.invited_at)}{x.reminded_at ? ` · Hatırlatma gönderildi: ${fmtDate(x.reminded_at)}` : ' · Yanıt bekleniyor'}</p>}
                  {x.status === 'completed' && <div className="mt-3 space-y-2 border-t border-gray-200 pt-3"><p>Öneri: <b>{RECOMMENDATION[x.recommendation]}</b> · Puan: <b>{x.score}/10</b></p><p className="whitespace-pre-line leading-relaxed text-ink-soft"><b>Yazara:</b> {x.comments_to_author}</p>{x.comments_to_editor && <p className="whitespace-pre-line leading-relaxed text-ink-soft"><b>Editöre gizli:</b> {x.comments_to_editor}</p>}{x.file_name && <DownloadButton url={`/editor/articles/${a.id}/assignments/${x.id}/file`} name={x.file_name} />}</div>}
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
  const [confirm, dialog] = useConfirm();
  const { data, loading, reload } = useFetch(() => api.get('/editor/issues'));
  const act = useAction();
  const [f, setF] = useState({ volume: '', number: '', year: new Date().getFullYear(), title: '' });
  const create = async (e) => { e.preventDefault(); if (await act.run(() => api.post('/editor/issues', { ...f, volume: +f.volume, number: +f.number, year: +f.year }), 'Sayı oluşturuldu.')) { setF({ ...f, volume: '', number: '', title: '' }); reload(); } };
  if (loading) return <Loading />;
  const publish = async (i) => { if (!(await confirm({ title: 'Sayıyı yayına almak istediğinize emin misiniz?', ok: 'Evet, yayına al', body: <p>Cilt {i.volume}, Sayı {i.number} herkese açılacak. Bu işlem geri alınamaz.</p> }))) return; if (await act.run(() => api.post(`/editor/issues/${i.id}/publish`), 'Sayı yayına alındı.')) reload(); };
  const state = (i) => <span className={`${pill} ${i.status === 'published' ? 'bg-brand-600 text-white' : 'bg-gold-100 text-gold-700 ring-1 ring-gold-200'}`}>{i.status === 'published' ? 'Yayında' : 'Planlanan'}</span>;
  return (
    <>
      <Header eyebrow="Editör paneli" title="Sayılar ve yayın" sub="Sayı oluşturun ve yayına açın. Makaleler, kabul sonrası makale sayfasından sayıya eklenir." />
      {dialog}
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
