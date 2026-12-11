import { getArticles } from "../lib/drupal.js";

// Fetched on the server for every request, from DRUPAL_URL in .env.
export const dynamic = "force-dynamic";

export default async function Home() {
  let articles = [];
  let error = null;
  try {
    articles = await getArticles(process.env.DRUPAL_URL);
  } catch (e) {
    error = e.message;
  }
  return (
    <main>
      <h1>Articles from Drupal</h1>
      {error && <p className="error">{error}</p>}
      {!error && articles.length === 0 && <p>No articles yet. Create one in Drupal.</p>}
      {articles.map((a) => (
        <article key={a.id}>
          <h2>{a.title}</h2>
          <time dateTime={a.created}>{a.created.slice(0, 10)}</time>
          <p>{a.excerpt}</p>
        </article>
      ))}
    </main>
  );
}
