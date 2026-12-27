import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api/client';
import { Alert, useAction, useFetch } from '../../components/ui';
import { ROLE_HOME } from '../../api/constants';

const home = (u) => ROLE_HOME[['admin', 'editor', 'reviewer', 'author'].find(r => u.roles.includes(r))] || '/panel/yazar';

const POINTS = [
  'Çift kör hakemlik: yazar ve hakem kimlikleri karşılıklı gizli kalır.',
  'Makalenizin hangi aşamada olduğunu panelden anlık izleyin.',
  'Yayımlanan makaleler DOI ile kalıcı olarak kayıt altına alınır.',
];

// Sol: dergi kimliği paneli, sağ: form. Mobilde panel üstte kompakt bir bantta yer alır.
function Shell({ eyebrow, title, intro, children, foot }) {
  const { data } = useFetch(() => api.get('/public/journal'));
  const name = data?.name || 'Axiom';
  return (
    <div className="container-page py-8 md:py-14">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lift lg:grid-cols-5">
        <aside className="relative bg-brand-600 p-6 text-white md:p-8 lg:col-span-2 lg:p-10" style={{ backgroundImage: 'linear-gradient(135deg, #243B53 0%, #1C2E42 100%)' }}>
          <span className="gold-rule mb-4" />
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">Hakemli akademik dergi</p>
          <p className="mt-3 font-serif text-2xl font-semibold leading-snug text-white md:text-3xl">{name}</p>
          <ul className="mt-6 hidden space-y-4 lg:block">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-3 text-sm leading-relaxed text-brand-100">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </aside>
        <div className="p-6 md:p-8 lg:col-span-3 lg:p-10">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-brand-600">{title}</h1>
          {intro && <p className="mt-2 text-sm text-ink-soft">{intro}</p>}
          <div className="mt-6">{children}</div>
          <p className="mt-6 border-t border-gray-200 pt-5 text-center text-sm text-ink-soft">{foot}</p>
        </div>
      </div>
    </div>
  );
}

function AField({ id, label, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

function PasswordInput({ id, name, value, onChange, minLength, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} name={name} type={show ? 'text' : 'password'} required minLength={minLength} autoComplete={autoComplete} className="input pr-20" value={value} onChange={onChange} />
      <button type="button" onClick={() => setShow(!show)} aria-pressed={show} className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-brand-600 hover:text-accent-600">
        {show ? 'Gizle' : 'Göster'}
      </button>
    </div>
  );
}

export function Login() {
  const { login } = useAuth(); const nav = useNavigate(); const a = useAction();
  const [f, setF] = useState({ email: '', password: '' });
  const submit = async (e) => { e.preventDefault(); const u = await a.run(() => login(f.email, f.password)); if (u) nav(home(u)); };
  const quick = (email) => setF({ email, password: 'demo1234' });
  return (
    <Shell eyebrow="Hesabınıza erişin" title="Giriş yap" intro="Makalelerinizi, değerlendirmelerinizi ve editoryal işlemlerinizi yönetmek için giriş yapın."
      foot={<>Hesabınız yok mu? <Link to="/kayit" className="text-link">Kayıt olun</Link></>}>
      <form onSubmit={submit} className="space-y-5">
        <Alert>{a.error}</Alert>
        <AField id="email" label="E-posta"><input id="email" name="email" type="email" required autoComplete="email" className="input" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></AField>
        <AField id="password" label="Şifre"><PasswordInput id="password" name="password" autoComplete="current-password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /></AField>
        <button className="btn-primary btn-lg w-full" disabled={a.busy}>{a.busy ? 'Giriş yapılıyor…' : 'Giriş yap'}</button>
      </form>
      {import.meta.env.DEV && <div className="mt-6 rounded-lg border border-gray-200 bg-paper p-4">
        <p className="mb-2 text-xs text-ink-soft">Demo hesaplar (şifre: demo1234)</p>
        <div className="flex flex-wrap gap-2">
          {[['Yazar', 'yazar@ornek.org'], ['Hakem', 'hakem1@ornek.org'], ['Editör', 'editor@ornek.org'], ['Admin', 'admin@ornek.org']].map(([l, e]) => <button key={e} type="button" onClick={() => quick(e)} className="btn-ghost px-3 py-1 text-xs">{l}</button>)}
        </div>
      </div>}
    </Shell>
  );
}

export function Register() {
  const { register } = useAuth(); const nav = useNavigate(); const a = useAction();
  const [f, setF] = useState({ full_name: '', email: '', password: '', affiliation: '', orcid: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => { e.preventDefault(); const u = await a.run(() => register(f)); if (u) nav(home(u)); };
  return (
    <Shell eyebrow="Yeni hesap" title="Yazar kaydı" intro="Makale göndermek ve süreci izlemek için hesap oluşturun."
      foot={<>Zaten hesabınız var mı? <Link to="/giris" className="text-link">Giriş yapın</Link></>}>
      <form onSubmit={submit} className="space-y-5">
        <Alert>{a.error}</Alert>
        <AField id="full_name" label="Ad Soyad"><input id="full_name" name="full_name" required autoComplete="name" className="input" value={f.full_name} onChange={set('full_name')} /></AField>
        <AField id="email" label="E-posta"><input id="email" name="email" type="email" required autoComplete="email" className="input" value={f.email} onChange={set('email')} /></AField>
        <AField id="password" label="Şifre" hint="En az 6 karakter"><PasswordInput id="password" name="password" minLength={6} autoComplete="new-password" value={f.password} onChange={set('password')} /></AField>
        <AField id="affiliation" label="Kurum"><input id="affiliation" name="affiliation" autoComplete="organization" className="input" value={f.affiliation} onChange={set('affiliation')} /></AField>
        <AField id="orcid" label="ORCID (isteğe bağlı)"><input id="orcid" name="orcid" className="input" placeholder="0000-0000-0000-0000" value={f.orcid} onChange={set('orcid')} /></AField>
        <button className="btn-primary btn-lg w-full" disabled={a.busy}>{a.busy ? 'Kaydediliyor…' : 'Kayıt ol'}</button>
      </form>
    </Shell>
  );
}
