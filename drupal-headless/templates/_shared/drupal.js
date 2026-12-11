// Reads published articles from Drupal's JSON:API.
// baseUrl is "" in the browser (the dev server proxies /jsonapi to Drupal)
// and the Drupal URL on the server.
export async function getArticles(baseUrl = "", limit = 10) {
  const params = new URLSearchParams({
    sort: "-created",
    "page[limit]": String(limit),
    "fields[node--article]": "title,body,created,path",
  });
  const res = await fetch(`${baseUrl}/jsonapi/node/article?${params}`, {
    headers: { Accept: "application/vnd.api+json" },
  });
  if (res.status === 404) {
    throw new Error("Drupal has no article content type at /jsonapi/node/article. Add one, or change the resource in drupal.js.");
  }
  if (!res.ok) throw new Error(`Drupal answered ${res.status} for ${res.url}`);
  const { data } = await res.json();
  return data.map((item) => ({
    id: item.id,
    title: item.attributes.title,
    created: item.attributes.created,
    path: item.attributes.path?.alias ?? null,
    excerpt: excerpt(item.attributes.body),
  }));
}

function excerpt(body) {
  const text = body?.summary || (body?.processed ?? "").replace(/<[^>]+>/g, " ");
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 200 ? `${clean.slice(0, 200)}…` : clean;
}
