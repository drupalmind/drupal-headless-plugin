import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getMe, signIn as apiSignIn, signOut as apiSignOut } from "../lib/api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // undefined while loading; then Drupal's answer from /api/editor/me.
  const [me, setMe] = useState(undefined);

  const refresh = useCallback(() => getMe().then(setMe).catch(() => setMe({ authenticated: false })), []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const signIn = async (name, pass) => setMe(await apiSignIn(name, pass));
  const signOut = async () => {
    if (me?.logout_token) await apiSignOut(me.logout_token).catch(() => {});
    setMe({ authenticated: false });
  };

  return <AuthContext.Provider value={{ me, refresh, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
