import type { EditorForm, Field, Item } from "./editor";
export function toRfc3339(value: string): string | null;
export function isEmptyItem(field: Field, item: Item): boolean;
export function buildDocument(form: EditorForm, values: Record<string, Item[]>, id?: string): any;
export function validate(form: EditorForm, values: Record<string, Item[]>): Record<string, string>;
export function mapServerErrors(form: EditorForm, errors: any[]): { fieldErrors: Record<string, string>; general: string[] };
export function cleanHtml(html: string): string;
