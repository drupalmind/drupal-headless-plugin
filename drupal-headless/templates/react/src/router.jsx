import { useEffect, useState } from "react";
import { currentPath, followLink, onNavigate } from "./lib/app.js";

export { match, navigate } from "./lib/app.js";

export function useLocation() {
  const [path, setPath] = useState(currentPath);
  useEffect(() => onNavigate(setPath), []);
  return { path };
}

export function Link({ to, onClick, ...rest }) {
  return <a href={to} onClick={(e) => { onClick?.(e); followLink(e, to); }} {...rest} />;
}
