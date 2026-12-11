import type { ContentPage, EditorForm, Field, Item, Me } from "./editor";
export class ApiError extends Error { status: number; errors: any[]; }
export function getMe(): Promise<Me>;
export function signIn(name: string, pass: string): Promise<Me>;
export function signOut(logoutToken: string): Promise<void>;
export function listContent(params: Record<string, string | number>): Promise<ContentPage>;
export function getForm(bundle: string, id?: string): Promise<EditorForm>;
export function searchReferences(url: string, q: string): Promise<{ type: string; id: string; label: string }[]>;
export function saveNode(form: EditorForm, document: any, id?: string): Promise<any>;
export function deleteNode(bundle: string, id: string): Promise<any>;
export function uploadFile(form: EditorForm, field: Field, file: File): Promise<Item>;
