import { Link, NavLink, Outlet, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { ROLE_HOME, ROLE_LABEL } from '../api/constants';
import { Loading, useFetch } from '../components/ui';

const MENUS = {
  author: [['/panel/yazar', 'Makalelerim', true], ['/panel/yazar/yeni', 'Yeni Makale']],
  reviewer: [['/panel/hakem', 'Hakemlik İstekleri', true]],
  editor: [['/panel/editor', 'Makale Kuyruğu', true], ['/panel/editor/sayilar', 'Sayılar / Yayın']],
  admin: [
    ['/panel/admin', 'Genel Bakış', true], ['/panel/admin/sayfalar', 'Sayfa & Duyurular'], ['/panel/admin/mail', 'Mail Şablonları'],
    ['/panel/admin/kullanicilar', 'Editör & Kullanıcılar'], ['/panel/admin/ayarlar', 'Sistem Ayarları'], ['/panel/admin/entegrasyon', 'Crossref & Zenodo'],
  ],
};

const navCls = ({ isActive }) =>
  `block rounded-md border-l-2 px-3 py-2 text-sm transition-colors ${isActive ? 'border-accent-600 bg-paper font-semibold text-brand-600' : 'border-transparent text-ink-soft hover:bg-paper hover:text-brand-600'}`;
const pillCls = ({ isActive }) =>
  `whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${isActive ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-ink-soft hover:border-brand-600'}`;

export default function DashboardLayout() {
  const { user, loading, logout } = useAuth();
  const nav = useNavigate();
  const path = useLocation().pathname;
  const { data: journal } = useFetch(() => api.get('/public/journal'));
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/giris" replace />;
  const roles = ['author', 'reviewer', 'editor', 'admin'].filter(r => user.roles.includes(r));
  const active = roles.find(r => path.startsWith(ROLE_HOME[r])) || roles[0];
  const name = journal?.name || 'Axiom';
  const out = () => { logout(); nav('/'); };

  return (
    <div className="flex min-h-screen bg-paper">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-gray-200 bg-white md:flex">
        <Link to="/" className="flex items-center gap-3 border-b border-gray-200 px-5 py-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand-600 font-serif text-lg font-semibold text-gold">{(name.match(/\p{L}/u) || ['D'])[0]}</span>
          <span className="font-serif text-base font-semibold leading-tight text-brand-600">{name}</span>
        </Link>
        {roles.length > 1 && (
          <div className="flex gap-1 border-b border-gray-200 p-3">
            {roles.map(r => <Link key={r} to={ROLE_HOME[r]} className={`flex-1 rounded-md px-2 py-1.5 text-center text-xs font-medium ${r === active ? 'bg-brand-600 text-white' : 'bg-gray-100 text-ink-soft hover:bg-gray-200'}`}>{ROLE_LABEL[r]}</Link>)}
          </div>
        )}
        <nav className="flex-1 space-y-1 p-3" aria-label="Panel menüsü">
          <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">{ROLE_LABEL[active]} paneli</p>
          {(MENUS[active] || []).map(([to, label, end]) => <NavLink key={to} to={to} end={!!end} className={navCls}>{label}</NavLink>)}
          <NavLink to="/panel/profil" className={navCls}>Profilim</NavLink>
        </nav>
        <div className="border-t border-gray-200 p-4 text-sm">
          <p className="font-medium text-ink">{user.full_name}</p>
          <p className="truncate text-xs text-ink-soft">{user.email}</p>
          <div className="mt-3 flex items-center justify-between text-xs">
            <Link to="/" className="text-link">Siteye dön</Link>
            <button onClick={out} className="font-medium text-accent-600 hover:underline">Çıkış yap</button>
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="border-b border-gray-200 bg-white md:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <Link to="/" className="truncate font-serif text-base font-semibold text-brand-600">{name}</Link>
            <button onClick={out} className="shrink-0 text-xs font-medium text-accent-600">Çıkış yap</button>
          </div>
          <div className="flex gap-2 overflow-x-auto px-4 pb-3">
            {roles.flatMap(r => MENUS[r]).map(([to, label]) => <NavLink key={to} to={to} end className={pillCls}>{label}</NavLink>)}
            <NavLink to="/panel/profil" className={pillCls}>Profilim</NavLink>
          </div>
        </div>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:p-8 lg:p-10"><Outlet /></main>
      </div>
    </div>
  );
}

export function RoleGate({ roles, children }) {
  const { user } = useAuth();
  if (!user) return null;
  if (user.roles.includes('admin') || roles.some(r => user.roles.includes(r))) return children;
  return <p className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">Bu sayfaya erişim yetkiniz yok.</p>;
}
