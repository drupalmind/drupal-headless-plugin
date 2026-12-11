export interface PublicArticle {
  id: string; title: string; subtitle: string | null; category: string | null; created: string;
  body: string; excerpt: string; image: { url: string; alt: string } | null; link: { uri: string; title?: string } | null;
}
export function listArticles(): Promise<PublicArticle[]>;
export function getArticle(id: string): Promise<PublicArticle>;
export function formatDate(iso: string): string;
export function label(value: string | null): string;
