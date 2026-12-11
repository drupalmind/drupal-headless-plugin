import { reactive } from "vue";
import { getMe, signIn as apiSignIn, signOut as apiSignOut } from "./lib/api.js";

// undefined while loading; then Drupal's answer from /api/editor/me.
export const auth = reactive({ me: undefined });

export const refresh = () =>
  getMe()
    .then((me) => (auth.me = me))
    .catch(() => (auth.me = { authenticated: false }));

export async function signIn(name, pass) {
  auth.me = await apiSignIn(name, pass);
}

export async function signOut() {
  if (auth.me?.logout_token) await apiSignOut(auth.me.logout_token).catch(() => {});
  auth.me = { authenticated: false };
}

refresh();
