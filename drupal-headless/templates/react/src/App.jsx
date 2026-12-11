import { AuthProvider, useAuth } from "./admin/auth.jsx";
import AdminShell from "./admin/AdminShell.jsx";
import ContentList from "./admin/ContentList.jsx";
import Login from "./admin/Login.jsx";
import NodeForm from "./admin/NodeForm.jsx";
import { adminRoute } from "./lib/app.js";
import { Link, match, useLocation } from "./router.jsx";
import { ArticlePage, Home, NotFound } from "./site/Site.jsx";
import { Toaster } from "./toast.jsx";

function Admin({ path }) {
  const { me } = useAuth();
  if (me === undefined) return <div className="center-page muted">Loading…</div>;
  if (path === "/admin/login" || !me.authenticated) return <Login next={path === "/admin/login" ? "/admin/content" : path} />;
  if (!me.can.overview) {
    return (
      <AdminShell>
        <section className="empty-state">
          <h1>Your account can't manage content</h1>
          <p className="muted">You're signed in as {me.name}, but your Drupal role doesn't include content permissions. Ask an administrator to give you the Content editor role.</p>
          <Link to="/" className="btn btn-secondary">View site</Link>
        </section>
      </AdminShell>
    );
  }
  const route = adminRoute(path);
  let page = <NotFound />;
  if (route.name === "content") page = <ContentList />;
  else if (route.name === "form") page = <NodeForm key={route.id ?? `add-${route.bundle}`} bundle={route.bundle} id={route.id} />;
  return <AdminShell>{page}</AdminShell>;
}

function Routes() {
  const { path } = useLocation();
  if (path === "/admin" || path.startsWith("/admin/")) return <Admin path={path} />;
  if (path === "/") return <Home />;
  const article = match("/articles/:id", path);
  if (article) return <ArticlePage id={article.id} />;
  return <NotFound />;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes />
      <Toaster />
    </AuthProvider>
  );
}
