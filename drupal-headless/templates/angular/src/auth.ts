import { signal } from "@angular/core";
import type { Me } from "./lib/editor";
import { getMe, signIn as apiSignIn, signOut as apiSignOut } from "./lib/api.js";

/** undefined while loading; then Drupal's answer from /api/editor/me. */
export const me = signal<Me | undefined>(undefined);

export const refresh = () =>
  getMe()
    .then((m) => me.set(m))
    .catch(() => me.set({ authenticated: false }));

export async function signIn(name: string, pass: string) {
  me.set(await apiSignIn(name, pass));
}

export async function signOut() {
  const token = me()?.logout_token;
  if (token) await apiSignOut(token).catch(() => {});
  me.set({ authenticated: false });
}

refresh();
