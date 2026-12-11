import { useEffect, useState } from "react";
import { onToasts } from "./lib/app.js";

export { notify } from "./lib/app.js";

export function Toaster() {
  const [toasts, setToasts] = useState([]);
  useEffect(() => onToasts(setToasts), []);
  return (
    <div className="toaster" role="status" aria-live="polite">
      {toasts.map((t) => <div key={t.id} className={`toast toast-${t.tone}`}>{t.message}</div>)}
    </div>
  );
}
