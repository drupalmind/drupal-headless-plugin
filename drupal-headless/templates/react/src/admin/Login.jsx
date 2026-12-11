import { useState } from "react";
import { Link, navigate } from "../router.jsx";
import { useAuth } from "./auth.jsx";

export default function Login({ next = "/admin/content" }) {
  const { signIn } = useAuth();
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !pass) return setError("Enter your username and password.");
    setBusy(true);
    setError(null);
    try {
      await signIn(name.trim(), pass);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.status === 400 ? "That username and password don't match. Try again." : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit} noValidate>
        <Link to="/" className="login-brand">{__SITE_NAME__}</Link>
        <h1>Sign in to manage content</h1>
        <p className="muted">Use your Drupal account. What you can do here follows your Drupal role.</p>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <label className="field-label" htmlFor="login-name">Username</label>
        <input id="login-name" autoComplete="username" value={name} onChange={(e) => { setName(e.target.value); setError(null); }} autoFocus />
        <label className="field-label" htmlFor="login-pass">Password</label>
        <input id="login-pass" type="password" autoComplete="current-password" value={pass} onChange={(e) => { setPass(e.target.value); setError(null); }} />
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}
