import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ROLE_HOME, ROLE_LABEL } from '../api/constants';
import { api } from '../api/client';
import { useFetch } from '../components/ui';

const navCls = ({ isActive }) =>
  `border-b-2 py-1 text-sm font-medium transition-colors ${
    isActive ? 'border-accent-600 text-brand-600' : 'border-transparent text-ink-soft hover:text-brand-600'
  }`;

// Gerçek ISSN yoksa (yer tutucu 0000-0000) gösterme
const realIssn = (v) => (v && !/^0{4}-?0{3}[0-9X]$/i.test(v) ? v : '');

export default function PublicLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const { data: pages } = useFetch(() => api.get('/public/pages'));
  const { data: journal } = useFetch(() => api.get('/public/journal'));

  const name = journal?.name || 'Axiom';
  const initial = (name.replace(/[^\p{L}]/gu, '')[0] || 'D').toUpperCase();
  const issn = realIssn(journal?.issn);
  const primaryRole = user && ['admin', 'editor', 'reviewer', 'author'].find((r) => user.roles.includes(r));
  const close = () => setOpen(false);

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      {/* Üst ince şerit */}
      <div className="bg-brand-600 text-xs text-brand-100">
        <div className="container-page flex items-center justify-between gap-4 py-2">
          <p className="hidden truncate sm:block">Hakemli akademik dergi{issn ? ` · ISSN ${issn}` : ''}</p>
          <div className="ml-auto flex items-center gap-4">
            {user ? (
              <>
                <Link to={ROLE_HOME[primaryRole] || '/panel/yazar'} className="font-medium text-white hover:text-gold">
                  {ROLE_LABEL[primaryRole] || 'Panel'} Paneli
                </Link>
                <button onClick={() => { logout(); nav('/'); }} className="hover:text-white">Çıkış</button>
              </>
            ) : (
              <>
                <Link to="/giris" className="hover:text-white">Giriş</Link>
                <Link to="/kayit" className="hover:text-white">Kayıt ol</Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Ana navigasyon */}
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur">
        <div className="container-page relative flex items-center justify-between py-4">
          <Link to="/" onClick={close} className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border-b-2 border-gold bg-brand-600 font-serif text-xl font-semibold text-white">{initial}</span>
            <span className="truncate font-serif text-xl font-semibold text-brand-600">{name}</span>
          </Link>

          <button
            className="rounded-md p-2 text-brand-600 hover:bg-gray-100 lg:hidden"
            onClick={() => setOpen(!open)}
            aria-label="Menüyü aç/kapat"
            aria-expanded={open}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>

          <nav
            onClick={close}
            aria-label="Ana menü"
            className={`${open ? 'flex' : 'hidden'} absolute left-0 right-0 top-full flex-col gap-4 border-b border-gray-200 bg-white px-5 py-5 shadow-soft sm:px-8 lg:static lg:flex lg:flex-row lg:items-center lg:gap-7 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none`}
          >
            <NavLink to="/" end className={navCls}>Ana Sayfa</NavLink>
            <NavLink to="/makaleler" className={navCls}>Makaleler</NavLink>
            <NavLink to="/sayilar" className={navCls}>Sayılar</NavLink>
            {pages?.slice(0, 2).map((p) => (
              <NavLink key={p.slug} to={`/sayfa/${p.slug}`} className={navCls}>{p.title}</NavLink>
            ))}
            {!user && <Link to="/kayit" className="btn-accent lg:ml-2">Makale Gönder</Link>}
            {user?.roles.includes('author') && <Link to="/panel/yazar/yeni" className="btn-accent lg:ml-2">Makale Gönder</Link>}
          </nav>
        </div>
      </header>

      <main className="flex-1"><Outlet /></main>

      {/* Alt bilgi */}
      <footer className="mt-16 bg-brand-700 text-brand-100">
        <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <p className="font-serif text-xl font-semibold text-white">{name}</p>
            <span className="gold-rule my-3" />
            <p className="text-sm leading-relaxed text-brand-200">
              Özgün araştırmaların çift kör hakemlik ile değerlendirildiği, süreci şeffaf biçimde izlenebilen akademik yayın platformu.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Keşfet</p>
            <ul className="mt-4 space-y-2 text-sm">
              <li><Link className="hover:text-white" to="/makaleler">Tüm makaleler</Link></li>
              <li><Link className="hover:text-white" to="/sayilar">Sayı arşivi</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Dergi</p>
            <ul className="mt-4 space-y-2 text-sm">
              {pages?.length ? pages.map((p) => (
                <li key={p.slug}><Link className="hover:text-white" to={`/sayfa/${p.slug}`}>{p.title}</Link></li>
              )) : <li className="text-brand-300">—</li>}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold">Yazar ve Hakemler</p>
            <ul className="mt-4 space-y-2 text-sm">
              <li><Link className="hover:text-white" to={user ? '/panel/yazar/yeni' : '/kayit'}>Makale gönder</Link></li>
              {!user && <li><Link className="hover:text-white" to="/giris">Giriş yap</Link></li>}
              {!user && <li><Link className="hover:text-white" to="/kayit">Yazar kaydı</Link></li>}
              {user && <li><Link className="hover:text-white" to={ROLE_HOME[primaryRole] || '/panel/yazar'}>Panelim</Link></li>}
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="container-page flex flex-col gap-1 py-5 text-xs text-brand-300 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} {name}. Tüm hakları saklıdır.</p>
            <p>Bu sistem bir ödev prototipidir; içerikler kurgusaldır.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
