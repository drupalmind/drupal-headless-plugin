// Loose types for the shared editor modules, for the Angular (TypeScript) starter.
// Field and form shapes come from Drupal's /api/editor/form endpoint.
export type Item = Record<string, any>;
export interface Field {
  name: string; public: string; label: string; description: string; required: boolean;
  type: string; widget: string; widget_settings: Record<string, any>; settings: Record<string, any>;
  cardinality: number; region: "main" | "meta"; relationship: boolean; scalar: boolean; properties: string[];
  value: Item[]; options?: { value?: any; id?: string; type?: string; label: string }[];
  allowed_formats?: string[]; autocomplete?: string; target_type?: string; problem?: string;
}
export interface EditorForm {
  type: { id: string; label: string }; jsonapi_type: string; jsonapi_path: string;
  entity: { id: string; nid: number; title: string; status: boolean; changed: string } | null;
  access: { delete: boolean }; formats: { id: string; label: string }[]; fields: Field[];
  skipped: { name: string; label: string; reason: string }[];
}
export interface Me {
  authenticated: boolean; id?: string; name?: string; roles?: { id: string; label: string }[];
  can?: { overview: boolean; drupal_admin: boolean };
  types?: { id: string; label: string; description: string; create: boolean }[];
  csrf_token?: string; logout_token?: string;
}
export interface ContentRow {
  id: string; nid: number; type: string; type_label: string; title: string; status: boolean;
  author: string | null; changed: string; can_update: boolean; can_delete: boolean;
}
export interface ContentPage { rows: ContentRow[]; total: number; page: number; page_size: number }
