// Navigation and notifications without a framework: a pushState router (the app
// has a handful of routes) and a toast event that any component can listen to.

export function navigate(to, { replace = false } = {}) {
  window.history[replace ? "replaceState" : "pushState"]({}, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}

export const currentPath = () => window.location.pathname;

export function onNavigate(callback) {
  const handler = () => callback(currentPath());
  window.addEventListener("popstate", handler);
  return () => window.removeEventListener("popstate", handler);
}

/** Matches "/admin/content/:bundle/:id" against a path; returns params or null. */
export function match(pattern, path) {
  const p = pattern.split("/").filter(Boolean);
  const s = path.split("/").filter(Boolean);
  if (p.length !== s.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(":")) params[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return params;
}

/** For link click handlers: navigates in-app unless the user wants a new tab. */
export function followLink(event, to) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(to);
}

/** The admin route for a path, shared by all three frontends. */
export function adminRoute(path) {
  let params;
  if (path === "/admin/login") return { name: "login" };
  if (path === "/admin" || path === "/admin/content") return { name: "content" };
  if ((params = match("/admin/content/add/:bundle", path))) return { name: "form", bundle: params.bundle, id: undefined };
  if ((params = match("/admin/content/:bundle/:id", path))) return { name: "form", bundle: params.bundle, id: params.id };
  return { name: "not-found" };
}

export function notify(message, tone = "success") {
  window.dispatchEvent(new CustomEvent("app:toast", { detail: { message, tone, id: Math.random() } }));
}

/** Calls back with the current toast list whenever it changes; returns an unsubscribe function. */
export function onToasts(callback) {
  let toasts = [];
  const add = (e) => {
    toasts = [...toasts, e.detail];
    callback(toasts);
    setTimeout(() => {
      toasts = toasts.filter((t) => t.id !== e.detail.id);
      callback(toasts);
    }, 3500);
  };
  window.addEventListener("app:toast", add);
  return () => window.removeEventListener("app:toast", add);
}

export const roleLabel = (me) => me?.roles?.map((r) => r.label).join(", ") || "Signed in";
