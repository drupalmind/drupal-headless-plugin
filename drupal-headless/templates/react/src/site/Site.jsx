import { useEffect, useState } from "react";
import { Link } from "../router.jsx";
import { useAuth } from "../admin/auth.jsx";
import { formatDate, getArticle, label, listArticles } from "../lib/content.js";

function SiteHeader() {
  const { me } = useAuth();
  return (
    <header className="site-header">
      <div className="wrap site-header-inner">
        <Link to="/" className="site-brand">{__SITE_NAME__}</Link>
        <nav className="site-nav">
          <Link to="/">Articles</Link>
          {me?.authenticated ? <Link to="/admin/content" className="btn btn-secondary btn-sm">Manage content</Link> : <Link to="/admin/login" className="btn btn-secondary btn-sm">Sign in</Link>}
        </nav>
      </div>
    </header>
  );
}

function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">Content from Drupal over JSON:API · Frontend in React</div>
    </footer>
  );
}

export function Home() {
  const [articles, setArticles] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => { listArticles().then(setArticles).catch((e) => setError(e.message)); }, []);
  const [lead, ...rest] = articles ?? [];

  return (
    <div className="site">
      <SiteHeader />
      <main className="wrap">
        <section className="hero">
          <p className="eyebrow">Latest</p>
          <h1>Stories from the newsroom</h1>
          <p className="hero-lede">Written and edited in this app, stored and managed in Drupal.</p>
        </section>
        {error && <div className="alert alert-danger">{error}</div>}
        {!articles && !error && <div className="grid">{[0, 1, 2].map((i) => <div key={i} className="card-skeleton" />)}</div>}
        {articles?.length === 0 && <p className="muted">No articles yet. Sign in and create the first one.</p>}
        {lead && (
          <Link to={`/articles/${lead.id}`} className="lead-card">
            {lead.image && <img src={lead.image.url} alt={lead.image.alt} />}
            <div className="lead-body">
              {lead.category && <span className="tag">{label(lead.category)}</span>}
              <h2>{lead.title}</h2>
              {lead.subtitle && <p className="subtitle">{lead.subtitle}</p>}
              <p>{lead.excerpt}</p>
              <time dateTime={lead.created}>{formatDate(lead.created)}</time>
            </div>
          </Link>
        )}
        {rest.length > 0 && (
          <div className="grid">
            {rest.map((a) => (
              <Link key={a.id} to={`/articles/${a.id}`} className="story-card">
                {a.image ? <img src={a.image.url} alt={a.image.alt} /> : <div className="story-placeholder" aria-hidden="true">{a.title.charAt(0)}</div>}
                <div className="story-body">
                  {a.category && <span className="tag">{label(a.category)}</span>}
                  <h3>{a.title}</h3>
                  <p>{a.subtitle || a.excerpt}</p>
                  <time dateTime={a.created}>{formatDate(a.created)}</time>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

export function ArticlePage({ id }) {
  const { me } = useAuth();
  const [article, setArticle] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    setArticle(null);
    getArticle(id).then(setArticle).catch((e) => setError(e.message));
  }, [id]);

  return (
    <div className="site">
      <SiteHeader />
      <main className="wrap article-wrap">
        <Link to="/" className="back-link">← All articles</Link>
        {error && <div className="alert alert-danger">{error}</div>}
        {!article && !error && <p className="muted">Loading…</p>}
        {article && (
          <article className="article">
            {article.category && <span className="tag">{label(article.category)}</span>}
            <h1>{article.title}</h1>
            {article.subtitle && <p className="article-subtitle">{article.subtitle}</p>}
            <div className="article-meta">
              <time dateTime={article.created}>{formatDate(article.created)}</time>
              {me?.can?.overview && <Link to={`/admin/content/article/${article.id}`} className="btn btn-secondary btn-sm">Edit</Link>}
            </div>
            {article.image && <img className="article-image" src={article.image.url} alt={article.image.alt} />}
            <div className="prose" dangerouslySetInnerHTML={{ __html: article.body }} />
            {article.link?.uri && (
              <p className="further">
                Further reading:{" "}
                <a href={article.link.uri.replace(/^internal:/, "")}>{article.link.title || article.link.uri.replace(/^internal:/, "")}</a>
              </p>
            )}
          </article>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

export function NotFound() {
  return (
    <div className="site">
      <SiteHeader />
      <main className="wrap"><section className="hero"><h1>Page not found</h1><p><Link to="/">Go to the homepage</Link></p></section></main>
    </div>
  );
}
