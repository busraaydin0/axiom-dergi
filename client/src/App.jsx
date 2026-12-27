import { Route, Routes, Navigate } from 'react-router-dom';
import PublicLayout from './layouts/PublicLayout';
import DashboardLayout, { RoleGate } from './layouts/DashboardLayout';
import Home from './pages/public/Home';
import Articles from './pages/public/Articles';
import ArticleDetail from './pages/public/ArticleDetail';
import { Issues, IssueDetail } from './pages/public/Issues';
import StaticPage from './pages/public/StaticPage';
import { Login, Register } from './pages/public/AuthPages';
import Profile from './pages/Profile';
import { AuthorList, Submit, AuthorDetail } from './pages/author/AuthorPages';
import { ReviewerList, ReviewerDetail } from './pages/reviewer/ReviewerPages';
import { EditorQueue, EditorDetail, EditorIssues } from './pages/editor/EditorPages';
import { AdminHome, AdminPagesMgmt, AdminMail, AdminUsers, AdminSettings, AdminIntegrations } from './pages/admin/AdminPages';

const gate = (roles, el) => <RoleGate roles={roles}>{el}</RoleGate>;

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="makaleler" element={<Articles />} />
        <Route path="makaleler/:id" element={<ArticleDetail />} />
        <Route path="sayilar" element={<Issues />} />
        <Route path="sayilar/:id" element={<IssueDetail />} />
        <Route path="sayfa/:slug" element={<StaticPage />} />
        <Route path="giris" element={<Login />} />
        <Route path="kayit" element={<Register />} />
      </Route>

      <Route path="panel" element={<DashboardLayout />}>
        <Route index element={<Navigate to="/panel/yazar" replace />} />
        <Route path="profil" element={<Profile />} />
        <Route path="yazar" element={gate(['author'], <AuthorList />)} />
        <Route path="yazar/yeni" element={gate(['author'], <Submit />)} />
        <Route path="yazar/:id" element={gate(['author'], <AuthorDetail />)} />
        <Route path="hakem" element={gate(['reviewer'], <ReviewerList />)} />
        <Route path="hakem/:id" element={gate(['reviewer'], <ReviewerDetail />)} />
        <Route path="editor" element={gate(['editor'], <EditorQueue />)} />
        <Route path="editor/sayilar" element={gate(['editor'], <EditorIssues />)} />
        <Route path="editor/:id" element={gate(['editor'], <EditorDetail />)} />
        <Route path="admin" element={gate([], <AdminHome />)} />
        <Route path="admin/sayfalar" element={gate([], <AdminPagesMgmt />)} />
        <Route path="admin/mail" element={gate([], <AdminMail />)} />
        <Route path="admin/kullanicilar" element={gate([], <AdminUsers />)} />
        <Route path="admin/ayarlar" element={gate([], <AdminSettings />)} />
        <Route path="admin/entegrasyon" element={gate([], <AdminIntegrations />)} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
