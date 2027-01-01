import { useState } from 'react';
import { api } from '../../api/client';
import { ROLE_LABEL, STATUS, fmtDateTime } from '../../api/constants';
import { useAuth } from '../../context/AuthContext';
import { Alert, Empty, Loading, useAction, useFetch } from '../../components/ui';

// --- Admin paneline özgü görsel yardımcılar (ortak bileşenlere dokunulmaz) ---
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
const pill = 'inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium';
const Badge = ({ status }) => <span className={`${pill} ${TONE[status] || 'bg-gray-100 text-gray-700'}`}>{STATUS[status]?.label || status}</span>;

const Header = ({ eyebrow = 'Yönetim paneli', title, sub, action }) => (
  <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6">
    <div className="min-w-0">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="mt-1 break-words font-serif text-2xl font-semibold text-brand-600 md:text-3xl">{title}</h1>
      {sub && <p className="mt-2 max-w-3xl text-sm text-ink-soft">{sub}</p>}
    </div>
    {action}
  </header>
);

const Section = ({ title, hint, children, className = '' }) => (
  <section className={`card ${className}`}>
    {title && <h2 className="font-serif text-lg font-semibold text-brand-600">{title}{hint && <span className="ml-2 font-sans text-xs font-normal text-ink-soft">{hint}</span>}</h2>}
    <div className={title ? 'mt-4' : ''}>{children}</div>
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

// Yatay kaydırmalı tablo (geniş içerik için)
const DT = ({ head, children }) => (
  <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-soft">
    <table className="min-w-full divide-y divide-gray-200">
      <thead className="bg-paper"><tr>{head.map((h, i) => <th key={i} className="th whitespace-nowrap">{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-gray-100">{children}</tbody>
    </table>
  </div>
);
const Msgs = ({ act }) => <><Alert>{act.error}</Alert><Alert type="ok">{act.ok}</Alert></>;
const linkBtn = 'text-sm font-medium text-brand-600 hover:text-accent-600 hover:underline';
const dangerBtn = 'text-sm font-medium text-accent-600 hover:underline';

export function AdminHome() {
  const { data, loading } = useFetch(() => api.get('/admin/stats'));
  if (loading || !data) return <Loading />;
  const total = data.byStatus.reduce((n, s) => n + s.c, 0);
  const cards = [['Kullanıcı', data.users], ['Makale', data.articles], ['Mail modu', data.mail_mode === 'simulate' ? 'Simülasyon' : 'Canlı']];
  return (
    <>
      <Header title="Genel bakış" sub="Sistem durumu ve makale dağılımı." />
      <dl className="grid gap-4 sm:grid-cols-3">
        {cards.map(([k, v]) => (
          <div key={k} className="card border-t-2 border-t-gold">
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{k}</dt>
            <dd className="mt-1 font-serif text-3xl font-semibold text-brand-600">{v}</dd>
          </div>
        ))}
      </dl>
      <Section title="Duruma göre makaleler" className="mt-6">
        {data.byStatus.length ? (
          <ul className="divide-y divide-gray-100">{data.byStatus.map(s => (
            <li key={s.status} className="flex items-center gap-4 py-3 text-sm">
              <span className="w-44 shrink-0"><Badge status={s.status} /></span>
              <span className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100 sm:block" aria-hidden="true"><span className="block h-full rounded-full bg-brand-600" style={{ width: `${total ? (s.c / total) * 100 : 0}%` }} /></span>
              <span className="ml-auto font-serif text-lg font-semibold text-brand-600">{s.c}</span>
            </li>))}</ul>
        ) : <p className="text-sm text-ink-soft">Henüz makale yok.</p>}
      </Section>
    </>
  );
}

// ---------- Sayfa / duyuru / künye ----------
export function AdminPagesMgmt() {
  const { data, loading, reload } = useFetch(() => api.get('/admin/pages'));
  const [edit, setEdit] = useState(null); const act = useAction();
  const [sure, setSure] = useState(null); // silme için ikinci dokunuş
  const KIND = { page: 'Sayfa', announcement: 'Duyuru', masthead: 'Künye' };
  const save = async (e) => {
    e.preventDefault();
    const fn = edit.id ? () => api.put(`/admin/pages/${edit.id}`, edit) : () => api.post('/admin/pages', edit);
    if (await act.run(fn, 'Kaydedildi.')) { setEdit(null); reload(); }
  };
  if (loading) return <Loading />;
  const del = async (p) => { if (sure !== p.id) { setSure(p.id); return; } setSure(null); if (await act.run(() => api.del(`/admin/pages/${p.id}`), 'Silindi.')) reload(); };
  const menuText = (p) => (p.in_menu ? `${p.menu_order}. sıra${p.menu_group ? ` · ${p.menu_group}` : ''}` : '—');
  const state = (p) => <span className={`${pill} ${p.published ? 'bg-brand-600 text-white' : 'bg-gold-100 text-gold-700 ring-1 ring-gold-200'}`}>{p.published ? 'Yayında' : 'Taslak'}</span>;
  return (
    <>
      <Header title="Sayfa ve içerik yönetimi" sub="Duyurular, künye ve statik sayfalar." action={!edit && <button className="btn-primary" onClick={() => setEdit({ slug: '', title: '', kind: 'page', content: '', published: true, in_menu: false, menu_order: 0, menu_group: '' })}>+ Yeni içerik</button>} />
      <div className="space-y-6">
        <Msgs act={act} />
        {edit ? (
          <form onSubmit={save} className="card mx-auto max-w-4xl space-y-5">
            <h2 className="font-serif text-lg font-semibold text-brand-600">{edit.id ? 'İçeriği düzenle' : 'Yeni içerik'}</h2>
            <div className="grid gap-4 md:grid-cols-3">
              <F id="title" label="Başlık"><input id="title" name="title" required className="input" value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} /></F>
              <F id="slug" label="Slug (URL)"><input id="slug" name="slug" required disabled={!!edit.id} className="input" value={edit.slug} onChange={e => setEdit({ ...edit, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} /></F>
              <F id="kind" label="Tür"><select id="kind" name="kind" disabled={!!edit.id} className="input" value={edit.kind} onChange={e => setEdit({ ...edit, kind: e.target.value })}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></F>
            </div>
            <F id="content" label="İçerik" hint="Bağlantı için her satıra “Ad: https://adres” yazın; sayfada adın kendisi tıklanır. Dizinler sayfası böyle hazırlanır."><textarea id="content" name="content" rows={10} className="input" value={edit.content} onChange={e => setEdit({ ...edit, content: e.target.value })} /></F>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" checked={!!edit.published} onChange={e => setEdit({ ...edit, published: e.target.checked })} /> Yayında</label>
            {edit.kind !== 'announcement' && (
              <fieldset className="grid gap-4 rounded-md border border-gray-200 p-4 md:grid-cols-3">
                <legend className="px-1 text-sm font-medium text-ink">Üst menü</legend>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="in_menu" checked={!!edit.in_menu} onChange={e => setEdit({ ...edit, in_menu: e.target.checked })} /> Menüde göster</label>
                <F id="menu_order" label="Sıra" hint="Küçük sayı önce gelir"><input id="menu_order" name="menu_order" type="number" className="input" value={edit.menu_order} onChange={e => setEdit({ ...edit, menu_order: e.target.value })} /></F>
                <F id="menu_group" label="Açılır menü adı (isteğe bağlı)" hint="Aynı adı yazdığınız sayfalar tek başlık altında açılır, örn. Hakkında"><input id="menu_group" name="menu_group" className="input" value={edit.menu_group} onChange={e => setEdit({ ...edit, menu_group: e.target.value })} /></F>
              </fieldset>
            )}
            <div className="flex gap-2"><button className="btn-primary">Kaydet</button><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Vazgeç</button></div>
          </form>
        ) : (
          <>
            <div className="hidden md:block">
              <DT head={['Başlık', 'Tür', 'Slug', 'Üst menü', 'Durum', '']}>
                {data.map(p => (
                  <tr key={p.id} className="hover:bg-paper/60"><td className="td font-serif text-base font-semibold text-brand-600">{p.title}</td><td className="td">{KIND[p.kind]}</td><td className="td font-mono text-xs text-ink-soft">{p.slug}</td><td className="td text-ink-soft">{menuText(p)}</td>
                    <td className="td">{state(p)}</td>
                    <td className="td space-x-4 whitespace-nowrap text-right"><button className={linkBtn} onClick={() => setEdit({ ...p, published: !!p.published })}>Düzenle</button>
                      <button className={dangerBtn} onClick={() => del(p)}>{sure === p.id ? 'Emin misiniz? Sil' : 'Sil'}</button></td></tr>
                ))}
              </DT>
            </div>
            <ul className="space-y-3 md:hidden">
              {data.map(p => (
                <li key={p.id} className="card">
                  <p className="font-serif text-lg font-semibold text-brand-600">{p.title}</p>
                  <p className="mt-1 text-xs text-ink-soft">{KIND[p.kind]} · <span className="font-mono">{p.slug}</span></p>
                  <div className="mt-2">{state(p)}</div>
                  <div className="mt-3 flex gap-4"><button className={linkBtn} onClick={() => setEdit({ ...p, published: !!p.published })}>Düzenle</button><button className={dangerBtn} onClick={() => del(p)}>{sure === p.id ? 'Emin misiniz? Sil' : 'Sil'}</button></div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}

// ---------- Mail şablonları + giden kutusu ----------
const MAIL_STATUS = { simulated: 'Gönderilmedi (simülasyon)', queued: 'Sırada', sent: 'Gönderildi', failed: 'Gönderilemedi', skipped: 'Örnek adres, atlandı' };
export function AdminMail() {
  const { data, loading, reload } = useFetch(() => api.get('/admin/mail-templates'));
  const { data: outbox, reload: reloadBox } = useFetch(() => api.get('/admin/mail-outbox'));
  const [edit, setEdit] = useState(null); const act = useAction();
  const { data: status } = useFetch(() => api.get('/admin/mail-status'));
  const [to, setTo] = useState('');
  const test = async (e) => { e.preventDefault(); await act.run(() => api.post('/admin/mail-test', { to }), 'Deneme maili gönderildi. Gelen kutunuzu ve istenmeyen klasörünü kontrol edin.'); };
  const retry = async (m) => { if (await act.run(() => api.post(`/admin/mail-outbox/${m.id}/retry`), 'Mail yeniden sıraya alındı.')) reloadBox(); };
  const [sure, setSure] = useState(null); // silme için ikinci dokunuş
  const save = async (e) => { e.preventDefault(); if (await act.run(() => (edit.key ? api.put(`/admin/mail-templates/${edit.key}`, edit) : api.post('/admin/mail-templates', edit)), 'Şablon kaydedildi.')) { setEdit(null); reload(); } };
  const toggle = async (t) => { if (await act.run(() => api.put(`/admin/mail-templates/${t.key}`, { ...t, auto: !t.auto }), t.auto ? 'Otomatik gönderim kapatıldı.' : 'Otomatik gönderim açıldı.')) reload(); };
  const del = async (t) => { if (sure !== t.key) { setSure(t.key); return; } setSure(null); if (await act.run(() => api.del(`/admin/mail-templates/${t.key}`), 'Şablon silindi.')) reload(); };
  if (loading) return <Loading />;
  return (
    <>
      <Header title="Mail şablonları" sub="Değişkenler: {{name}}, {{article_title}}, {{note}}, {{due_date}}, {{doi}}, {{login_url}}, {{journal_name}}. Davet mailinde ayrıca {{abstract}}, editör maillerinde {{reviewer_name}} kullanılabilir."
        action={!edit && <button className="btn-primary" onClick={() => setEdit({ name: '', subject: '[{{journal_name}}] ', body: 'Sayın {{name}},\n\n', custom: 1 })}>+ Yeni şablon</button>} />
      <div className="space-y-8">
        <Msgs act={act} />
        {edit ? (
          <form onSubmit={save} className="card mx-auto max-w-4xl space-y-5"><h2 className="font-serif text-lg font-semibold text-brand-600">{edit.key ? edit.name : 'Yeni şablon'}</h2>
            {!!edit.custom && <F id="name" label="Şablon adı" hint="Eklediğiniz şablonları editör, makale sayfasındaki “Şablonla mail gönder” bölümünden gönderir."><input id="name" name="name" required className="input" value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} /></F>}
            <F id="subject" label="Konu"><input id="subject" name="subject" required className="input" value={edit.subject} onChange={e => setEdit({ ...edit, subject: e.target.value })} /></F>
            <F id="body" label="İçerik"><textarea id="body" name="body" required rows={9} className="input font-mono text-xs" value={edit.body} onChange={e => setEdit({ ...edit, body: e.target.value })} /></F>
            <div className="flex gap-2"><button className="btn-primary">Kaydet</button><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Vazgeç</button></div></form>
        ) : (
          <DT head={['Şablon', 'Konu', 'Gönderim', '']}>{data.map(t => <tr key={t.key} className="hover:bg-paper/60"><td className="td font-medium text-brand-600">{t.name}</td><td className="td text-ink-soft">{t.subject}</td><td className="td whitespace-nowrap">{t.custom ? <span className="text-xs text-ink-soft">Editör elle gönderir</span> : <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-600" checked={!!t.auto} disabled={act.busy} onChange={() => toggle(t)} /> Otomatik</label>}</td>
            <td className="td space-x-4 whitespace-nowrap text-right"><button className={linkBtn} onClick={() => setEdit(t)}>Düzenle</button>{!!t.custom && <button className={dangerBtn} onClick={() => del(t)}>{sure === t.key ? 'Emin misiniz? Sil' : 'Sil'}</button>}</td></tr>)}</DT>
        )}
        {status && (
          <section className="card">
            <h2 className="font-serif text-lg font-semibold text-brand-600">Gerçek gönderim: {status.ready ? 'açık' : 'kapalı'}</h2>
            <p className="mt-1 text-sm text-ink-soft">{status.ready ? `Mailler ${status.from} adresinden gönderiliyor.` : status.problem ? `${status.problem}. Mailler yalnızca aşağıdaki kutuda görünür.` : 'Bilgiler tamam. Başlatmak için Sistem Ayarları’nda modu live yapın.'}{status.from_env.length > 0 && ' Bilgilerin bir kısmı sunucunun ortam değişkenlerinden geliyor; onlar Sistem Ayarları’ndan önceliklidir.'}</p>
            <form onSubmit={test} className="mt-4 flex flex-wrap gap-3">
              <input type="email" required name="mail_test" aria-label="Deneme mailinin gideceği adres" placeholder="Kendi mail adresiniz" className="input max-w-xs" value={to} onChange={e => setTo(e.target.value)} />
              <button className="btn-ghost" disabled={act.busy || !!status.problem}>Deneme maili gönder</button>
            </form>
          </section>
        )}
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-serif text-xl font-semibold text-brand-600">Giden kutusu</h2><button className="btn-ghost text-xs" onClick={reloadBox}>Yenile</button></div>
          {outbox?.length ? (
            <DT head={['Tarih', 'Alıcı', 'Konu', 'Durum']}>{outbox.map(m => <tr key={m.id} title={m.body}><td className="td whitespace-nowrap text-xs text-ink-soft">{fmtDateTime(m.created_at)}</td><td className="td">{m.to_email}</td><td className="td">{m.subject}</td><td className="td"><span className={`${pill} ${m.status === 'sent' ? 'bg-emerald-50 text-emerald-800' : m.status === 'failed' ? 'bg-accent-600/10 text-accent-600' : 'bg-gray-100 text-gray-700'}`}>{MAIL_STATUS[m.status] || m.status}</span>{m.error && <p className="mt-1 max-w-xs text-xs text-ink-soft">{m.error}</p>}{m.status === 'failed' && <button className={`${linkBtn} mt-1 block`} disabled={act.busy} onClick={() => retry(m)}>Yeniden dene</button>}</td></tr>)}</DT>
          ) : <Empty>Henüz mail üretilmedi.</Empty>}
        </section>
      </div>
    </>
  );
}

// ---------- Editör ve kullanıcı yönetimi ----------
export function AdminUsers() {
  const { user: me } = useAuth();
  const { data, loading, reload } = useFetch(() => api.get('/admin/users'));
  const act = useAction();
  const [f, setF] = useState({ email: '', full_name: '', affiliation: '' });
  const [temp, setTemp] = useState(null);
  const answer = (u, body, msg) => act.run(() => api.put(`/admin/users/${u.id}`, body), msg).then(reload);
  const add = async (e) => { e.preventDefault(); const r = await act.run(() => api.post('/admin/editors', f), 'Editör yetkisi verildi.'); if (r) { setTemp(r.temp_password ? { email: r.email, password: r.temp_password } : null); setF({ email: '', full_name: '', affiliation: '' }); reload(); } };
  const toggleRole = (u, role) => act.run(() => api.put(`/admin/users/${u.id}`, { roles: u.roles.includes(role) ? u.roles.filter(r => r !== role) : [...u.roles, role] })).then(reload);
  const toggleActive = (u) => act.run(() => api.put(`/admin/users/${u.id}`, { active: !u.active })).then(reload);
  if (loading) return <Loading />;
  const requests = data.filter(u => u.reviewer_requested);
  const roleBtns = (u) => (
    <div className="flex flex-wrap gap-1.5">{Object.entries(ROLE_LABEL).map(([r, l]) => (
      <button key={r} aria-pressed={u.roles.includes(r)} disabled={u.id === me.id && r === 'admin'} onClick={() => toggleRole(u, r)} className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${u.roles.includes(r) ? 'bg-brand-600 text-white' : 'bg-gray-100 text-ink-soft hover:bg-gray-200'}`}>{l}</button>))}</div>
  );
  const activeBtn = (u) => <button disabled={u.id === me.id} className={`${pill} ${u.active ? 'bg-emerald-50 text-emerald-800' : 'bg-accent-600/10 text-accent-600'} hover:underline disabled:no-underline`} onClick={() => toggleActive(u)}>{u.active ? 'Aktif' : 'Pasif'}</button>;
  return (
    <>
      <Header title="Editör ve kullanıcı yönetimi" sub="Rol atayın, hesapları aktif/pasif yapın." />
      <div className="space-y-6">
        <Msgs act={act} />
        {temp && (
          <div className="card border-l-4 border-l-gold bg-gold-100/40 text-sm">
            <p>{temp.email} için geçici şifre: <code className="select-all font-mono font-semibold">{temp.password}</code></p>
            <p className="mt-1 text-xs text-ink-soft">Yalnızca bir kez gösterilir. Kullanıcı giriş yaptıktan sonra profilinden değiştirmeli.</p>
          </div>
        )}
        {requests.length > 0 && (
          <section className="card border-l-4 border-l-accent-600">
            <h2 className="font-serif text-lg font-semibold text-brand-600">Hakemlik talepleri</h2>
            <ul className="mt-3 divide-y divide-gray-200">{requests.map(u => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 text-sm"><p className="font-medium text-brand-600">{u.full_name}</p><p className="break-all text-xs text-ink-soft">{u.email}{u.affiliation && ` · ${u.affiliation}`}</p></div>
                <div className="flex gap-2">
                  <button className="btn-ghost text-xs" disabled={act.busy} onClick={() => answer(u, { reviewer_requested: false }, 'Talep reddedildi.')}>Reddet</button>
                  <button className="btn-primary text-xs" disabled={act.busy} onClick={() => answer(u, { roles: [...u.roles, 'reviewer'] }, 'Hakem rolü verildi.')}>Onayla</button>
                </div>
              </li>))}</ul>
          </section>
        )}
        <form onSubmit={add} className="card">
          <h2 className="font-serif text-lg font-semibold text-brand-600">Editör ekle / yetkilendir</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input required type="email" name="email" aria-label="E-posta" placeholder="E-posta" className="input" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} />
            <input required name="full_name" aria-label="Ad Soyad" placeholder="Ad Soyad" className="input" value={f.full_name} onChange={e => setF({ ...f, full_name: e.target.value })} />
            <input name="affiliation" aria-label="Kurum" placeholder="Kurum" className="input" value={f.affiliation} onChange={e => setF({ ...f, affiliation: e.target.value })} />
            <button className="btn-primary">Editör ekle / yetkilendir</button>
          </div>
        </form>
        <div className="hidden md:block">
          <DT head={['Kullanıcı', 'Roller', 'Durum']}>
            {data.map(u => (
              <tr key={u.id} className="hover:bg-paper/60"><td className="td"><p className="font-medium text-brand-600">{u.full_name}</p><p className="text-xs text-ink-soft">{u.email}</p></td>
                <td className="td">{roleBtns(u)}</td>
                <td className="td">{activeBtn(u)}</td></tr>
            ))}
          </DT>
        </div>
        <ul className="space-y-3 md:hidden">
          {data.map(u => (
            <li key={u.id} className="card">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-medium text-brand-600">{u.full_name}</p><p className="break-all text-xs text-ink-soft">{u.email}</p></div>{activeBtn(u)}</div>
              <div className="mt-3">{roleBtns(u)}</div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

// ---------- Sistem ayarları ----------
const GROUPS = [
  ['Dergi', [['journal_name', 'Dergi adı'], ['journal_abbrev', 'Kısaltma (DOI son eki)'], ['journal_issn', 'ISSN'], ['site_url', 'Site adresi']]],
  ['Ana sayfa yazıları', [['home_title', 'Büyük başlık', 'long'], ['home_intro', 'Tanıtım yazısı', 'long'], ['home_about_title', 'Dergi kimliği başlığı', 'long'], ['home_about_text', 'Dergi kimliği yazısı', 'long']]],
  ['Hakem davetleri', [['invite_remind_days', 'Kaç gün yanıt gelmezse hatırlatma maili gitsin?', 'number'], ['invite_expire_days', 'Hatırlatmadan kaç gün sonra davet kapansın?', 'number'], ['auto_reassign', 'Ret veya yanıtsızlıkta sıradaki uygun hakemi otomatik davet et', ['kapalı', 'açık']]]],
  ['Hazır red gerekçeleri', [['reject_reasons', 'Her satıra bir gerekçe yazın: “Kısa ad: Yazara gidecek açıklama”', 'long']]],
  ['Mail gönderimi', [['mail_mode', 'Mod (live: mailler gerçekten gider)', ['simulate', 'live']], ['mail_from', 'Gönderen adres (örneğin noreply@dergi-alan-adiniz)'], ['mail_provider', 'Gönderim yolu', ['smtp', 'brevo']], ['brevo_api_key', 'Brevo API anahtarı (yol brevo ise)', 'password'], ['smtp_host', 'SMTP sunucu'], ['smtp_port', 'SMTP portu'], ['smtp_user', 'SMTP kullanıcısı'], ['smtp_password', 'SMTP şifresi', 'password']]],
  ['Crossref', [['crossref_mode', 'Mod', ['simulate', 'live']], ['crossref_prefix', 'DOI öneki'], ['crossref_username', 'Kullanıcı adı'], ['crossref_password', 'Şifre / API anahtarı', 'password'], ['crossref_depositor_email', 'Depositor e-posta']]],
  ['Zenodo', [['zenodo_mode', 'Mod', ['simulate', 'live']], ['zenodo_token', 'API token', 'password'], ['zenodo_license', 'Lisans']]],
];
export function AdminSettings() {
  const { data, loading } = useFetch(() => api.get('/admin/settings'));
  const [f, setF] = useState(null); const act = useAction();
  if (loading || !data) return <Loading />;
  const v = f || data;
  const save = async (e) => { e.preventDefault(); await act.run(() => api.put('/admin/settings', v), 'Ayarlar kaydedildi.'); };
  const check = async () => { const r = await act.run(() => api.post('/admin/run-reminders')); if (r) act.setOk(`Davetler kontrol edildi: ${r.reminded} hatırlatma gönderildi, ${r.expired} davet kapandı.`); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  return (
    <>
      <Header title="Sistem ayarları" sub="Mail gönderimi, 'live' seçilip bilgiler girilince gerçekten çalışır. Crossref ve Zenodo bu sürümde yalnızca simülasyondur." />
      <form onSubmit={save} className="mx-auto max-w-4xl space-y-6"><Msgs act={act} />
        {GROUPS.map(([title, fields]) => (
          <Section key={title} title={title}>
            <div className={`grid gap-5 ${fields.length > 1 ? 'md:grid-cols-2' : ''}`}>{fields.map(([k, label, extra]) => (
              <F key={k} id={k} label={label}>{extra === 'long' ? <textarea id={k} name={k} rows={k === 'reject_reasons' ? 8 : 3} className="input" value={v[k] || ''} onChange={e => setF({ ...v, [k]: e.target.value })} /> : Array.isArray(extra)
                ? <select id={k} name={k} className="input" value={v[k] || ''} onChange={e => setF({ ...v, [k]: e.target.value })}>{extra.map(o => <option key={o}>{o}</option>)}</select>
                : <input id={k} name={k} type={extra || 'text'} min={extra === 'number' ? 0 : undefined} autoComplete={extra === 'password' ? 'new-password' : 'off'} className="input" value={v[k] || ''} onChange={e => setF({ ...v, [k]: e.target.value })} />}</F>))}</div>
          </Section>
        ))}
        <div className="flex flex-wrap gap-3"><button className="btn-primary btn-lg" disabled={act.busy}>{act.busy ? 'Kaydediliyor…' : 'Ayarları kaydet'}</button><button type="button" className="btn-ghost btn-lg" disabled={act.busy} onClick={check}>Yanıtsız davetleri şimdi kontrol et</button></div></form>
    </>
  );
}

// ---------- Crossref & Zenodo ----------
export function AdminIntegrations() {
  const { data, loading, reload } = useFetch(() => api.get('/admin/integrations/articles'));
  const { data: logs, reload: reloadLogs } = useFetch(() => api.get('/admin/integrations/logs'));
  const [view, setView] = useState(null); const act = useAction();
  const run = async (kind, id) => {
    const r = await act.run(() => api.post(`/admin/integrations/${kind}/${id}`), kind === 'crossref' ? 'DOI/metadata hazırlandı (simülasyon).' : 'Zenodo kaydı oluşturuldu (simülasyon).');
    if (r) { setView({ kind, ...r }); reload(); reloadLogs(); }
  };
  if (loading) return <Loading />;
  return (
    <>
      <Header title="Crossref & Zenodo" sub="Kabul edilmiş/yayınlanmış makaleler için DOI metadata'sı ve arşiv kaydı. Dış ağa çağrı yapılmaz." />
      <div className="space-y-8"><Msgs act={act} />
        {data.length ? <DT head={['Makale', 'Durum', 'DOI', 'Zenodo', '']}>
          {data.map(a => (
            <tr key={a.id} className="hover:bg-paper/60"><td className="td min-w-[14rem] font-serif text-base font-semibold text-brand-600">{a.title}</td><td className="td"><Badge status={a.status} /></td>
              <td className="td font-mono text-xs">{a.doi || '—'}</td><td className="td font-mono text-xs">{a.zenodo_id || '—'}</td>
              <td className="td space-x-2 whitespace-nowrap text-right"><button className="btn-ghost px-3 py-1 text-xs" disabled={act.busy} onClick={() => run('crossref', a.id)}>DOI / XML</button><button className="btn-ghost px-3 py-1 text-xs" disabled={act.busy} onClick={() => run('zenodo', a.id)}>Zenodo</button></td></tr>))}
        </DT> : <Empty>Henüz kabul edilmiş makale yok.</Empty>}
        {view && <Section title={view.kind === 'crossref' ? `Crossref deposit XML — ${view.doi}` : `Zenodo kaydı — ${view.url}`}>
          <pre className="max-h-80 overflow-auto rounded-lg border border-gray-200 bg-paper p-4 text-xs">{view.kind === 'crossref' ? view.xml : JSON.stringify(view.metadata, null, 2)}</pre></Section>}
        <section><h2 className="mb-3 font-serif text-xl font-semibold text-brand-600">İşlem günlüğü</h2>
          {logs?.length ? <DT head={['Tarih', 'Servis', 'Makale', 'Mod', 'Yanıt']}>{logs.map(l => <tr key={l.id}><td className="td whitespace-nowrap text-xs text-ink-soft">{fmtDateTime(l.created_at)}</td><td className="td capitalize">{l.provider}</td><td className="td">#{l.article_id}</td><td className="td">{l.mode}</td><td className="td max-w-xs truncate font-mono text-xs text-ink-soft" title={l.response_payload}>{l.response_payload}</td></tr>)}</DT> : <Empty>Kayıt yok.</Empty>}</section>
      </div>
    </>
  );
}
