import { useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABEL } from '../api/constants';
import { Alert, Field, useAction } from '../components/ui';

export default function Profile() {
  const { user, setUser } = useAuth(); const a = useAction();
  const [f, setF] = useState({ full_name: user.full_name, affiliation: user.affiliation, orcid: user.orcid, expertise: user.expertise, bio: user.bio, password: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => { e.preventDefault(); const u = await a.run(() => api.put('/auth/me', f), 'Profil güncellendi.'); if (u) { setUser(u); setF({ ...f, password: '' }); } };
  const becomeReviewer = async () => { const u = await a.run(() => api.post('/auth/me/become-reviewer'), 'Talebiniz yöneticiye iletildi.'); if (u) setUser(u); };
  return (
    <>
      <header className="mb-8 border-b border-gray-200 pb-6">
        <p className="eyebrow">Hesap</p>
        <h1 className="mt-1 font-serif text-2xl font-semibold text-brand-600 md:text-3xl">Profilim</h1>
        <p className="mt-2 break-words text-sm text-ink-soft">{`${user.email} · Roller: ${user.roles.map(r => ROLE_LABEL[r]).join(', ')}`}</p>
      </header>
      <form onSubmit={save} className="card mx-auto max-w-3xl space-y-4 md:p-8">
        <Alert>{a.error}</Alert><Alert type="ok">{a.ok}</Alert>
        <Field label="Ad Soyad"><input required className="input" value={f.full_name} onChange={set('full_name')} /></Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Kurum"><input className="input" value={f.affiliation} onChange={set('affiliation')} /></Field>
          <Field label="ORCID"><input className="input" value={f.orcid} onChange={set('orcid')} /></Field>
        </div>
        <Field label="Uzmanlık alanları" hint="Hakem eşleştirmesi için virgülle ayırın"><input className="input" value={f.expertise} onChange={set('expertise')} /></Field>
        <Field label="Kısa özgeçmiş"><textarea rows={3} className="input" value={f.bio} onChange={set('bio')} /></Field>
        <Field label="Yeni şifre" hint="Değiştirmek istemiyorsanız boş bırakın"><input type="password" className="input" value={f.password} onChange={set('password')} /></Field>
        <div className="flex flex-wrap gap-3"><button className="btn-primary" disabled={a.busy}>Kaydet</button>
          {!user.roles.includes('reviewer') && !!user.reviewer_requested && <p className="self-center text-sm text-ink-soft">Hakemlik talebiniz onay bekliyor.</p>}
          {!user.roles.includes('reviewer') && !user.reviewer_requested && <button type="button" onClick={becomeReviewer} className="btn-ghost">Hakemlik için başvur</button>}</div>
      </form>
    </>
  );
}
