import { Link } from "../router.jsx";
import { roleLabel } from "../lib/app.js";
import { useAuth } from "./auth.jsx";

const DRUPAL_URL = __DRUPAL_URL__;

export default function AdminShell({ children }) {
  const { me, signOut } = useAuth();
  const role = roleLabel(me);
  return (
    <div className="admin">
      <header className="admin-bar">
        <Link to="/admin/content" className="admin-brand">{__SITE_NAME__}</Link>
        <nav className="admin-nav" aria-label="Admin">
          <Link to="/admin/content" className="is-active">Content</Link>
          <Link to="/">View site</Link>
          {me?.can?.drupal_admin && DRUPAL_URL && (
            <a href={`${DRUPAL_URL}/admin`} target="_blank" rel="noreferrer" title="Users, roles and content types are managed in Drupal">Drupal admin ↗</a>
          )}
        </nav>
        <div className="admin-user">
          <span className="admin-user-name">{me?.name}</span>
          <span className="badge badge-role">{role}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <main className="admin-main">{children}</main>
    </div>
  );
}
