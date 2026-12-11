// Reads published articles from Drupal's JSON:API for the public site.

async function get(url) {
  const res = await fetch(url, { headers: { Accept: "application/vnd.api+json" } });
  if (!res.ok) {
    const err = new Error(res.status === 404 || res.status === 403 ? "This article isn't available." : `Drupal answered ${res.status}.`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// Sites without an image field can't include it; retry without.
async function getWithImages(url) {
  try {
    return await get(`${url}${url.includes("?") ? "&" : "?"}include=field_image`);
  } catch (e) {
    if (e.status === 400) return get(url);
    throw e;
  }
}

function excerpt(body) {
  if (!body) return "";
  if (body.summary) return body.summary;
  const text = (body.processed ?? body.value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return text.length > 180 ? `${text.slice(0, 177).replace(/\s+\S*$/, "")}…` : text;
}

function shape(doc) {
  const files = new Map((doc.included ?? []).filter((i) => i.type === "file--file").map((f) => [f.id, f.attributes.uri?.url]));
  const one = (node) => {
    const a = node.attributes;
    const image = node.relationships?.field_image?.data;
    return {
      id: node.id,
      title: a.title,
      subtitle: a.field_subtitle ?? null,
      category: a.field_category ?? null,
      created: a.created,
      body: a.body?.processed ?? "",
      excerpt: excerpt(a.body),
      image: image && files.get(image.id) ? { url: files.get(image.id), alt: image.meta?.alt ?? "" } : null,
      link: a.field_further_reading ?? null,
    };
  };
  return Array.isArray(doc.data) ? doc.data.map(one) : one(doc.data);
}

export const listArticles = () => getWithImages("/jsonapi/node/article?filter[status]=1&sort=-sticky,-created&page[limit]=12").then(shape);
export const getArticle = (id) => getWithImages(`/jsonapi/node/article/${encodeURIComponent(id)}`).then(shape);

export const formatDate = (iso) => new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
export const label = (value) => (value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ") : "");
