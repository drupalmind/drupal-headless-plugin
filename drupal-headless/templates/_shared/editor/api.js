// Talks to Drupal through the dev server's proxy, signed in with Drupal's own
// session cookie. Drupal checks every permission again on each request.

let csrfToken = null;

export class ApiError extends Error {
  constructor(status, message, errors = []) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

const STATUS_MESSAGES = {
  400: "Drupal couldn't use that request.",
  401: "Your session expired. Sign in again.",
  403: "Your account doesn't have permission for this.",
  404: "That content doesn't exist, or was deleted.",
  409: "Someone else changed this content. Reload and try again.",
};

async function request(method, url, { body, headers = {}, raw = false } = {}) {
  const jsonapi = url.startsWith("/jsonapi");
  const h = { Accept: jsonapi ? "application/vnd.api+json" : "application/json", ...headers };
  if (body !== undefined && !raw) h["Content-Type"] = jsonapi ? "application/vnd.api+json" : "application/json";
  if (method !== "GET" && csrfToken) h["X-CSRF-Token"] = csrfToken;
  const res = await fetch(url, {
    method,
    headers: h,
    credentials: "same-origin",
    body: raw ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null; // Drupal answers some errors with an HTML page.
  }
  if (!res.ok) {
    const errors = data?.errors ?? [];
    const message =
      errors.map((e) => e.detail || e.title).filter(Boolean).join(" ") ||
      data?.message ||
      STATUS_MESSAGES[res.status] ||
      `Drupal answered ${res.status}.`;
    throw new ApiError(res.status, message, errors);
  }
  return data;
}

export async function getMe() {
  const me = await request("GET", "/api/editor/me");
  csrfToken = me.csrf_token ?? null;
  return me;
}

export async function signIn(name, pass) {
  await request("POST", "/user/login?_format=json", { body: { name, pass } });
  return getMe();
}

export async function signOut(logoutToken) {
  try {
    await request("POST", `/user/logout?_format=json&token=${encodeURIComponent(logoutToken)}`);
  } finally {
    csrfToken = null;
  }
}

export const listContent = (params) =>
  request("GET", `/api/editor/content?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null))}`);

export const getForm = (bundle, id) => request("GET", `/api/editor/form/node/${bundle}${id ? `?id=${encodeURIComponent(id)}` : ""}`);

export const searchReferences = (url, q) => request("GET", `${url}?q=${encodeURIComponent(q)}`);

export function saveNode(form, document, id) {
  const base = `/jsonapi${form.jsonapi_path}`;
  return id ? request("PATCH", `${base}/${id}`, { body: document }) : request("POST", base, { body: document });
}

export const deleteNode = (bundle, id) => request("DELETE", `/jsonapi/node/${bundle}/${id}`);

/** Uploads to JSON:API's file endpoint for the field; the file is attached on save. */
export async function uploadFile(form, field, file) {
  const res = await request("POST", `/jsonapi${form.jsonapi_path}/${field.public}`, {
    raw: true,
    body: file,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `file; filename="${encodeURIComponent(file.name)}"`,
    },
  });
  const f = res.data;
  return { type: f.type, id: f.id, label: f.attributes.filename, url: f.attributes.uri?.url, meta: {} };
}
