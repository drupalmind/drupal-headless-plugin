export interface Toast { message: string; tone: "success" | "danger"; id: number }
export type AdminRoute = { name: "login" } | { name: "content" } | { name: "form"; bundle: string; id: string | undefined } | { name: "not-found" };
export function navigate(to: string, options?: { replace?: boolean }): void;
export function currentPath(): string;
export function onNavigate(callback: (path: string) => void): () => void;
export function match(pattern: string, path: string): Record<string, string> | null;
export function followLink(event: MouseEvent, to: string): void;
export function adminRoute(path: string): AdminRoute;
export function notify(message: string, tone?: "success" | "danger"): void;
export function onToasts(callback: (toasts: Toast[]) => void): () => void;
export function roleLabel(me: import("./editor").Me | undefined): string;
