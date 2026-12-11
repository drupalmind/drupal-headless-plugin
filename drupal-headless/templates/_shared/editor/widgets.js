// Framework-free helpers for the content editor. React, Vue and Angular each
// render these "kinds" with their own components.

/** Drupal widget type -> the editor control that renders it. */
export const WIDGET_KINDS = {
  string_textfield: "text",
  string_textarea: "textarea",
  text_textfield: "formatted",
  text_textarea: "formatted",
  text_textarea_with_summary: "formatted",
  boolean_checkbox: "toggle",
  number: "number",
  email_default: "email",
  telephone_default: "tel",
  uri: "url",
  link_default: "link",
  datetime_timestamp: "timestamp",
  datetime_default: "date",
  path: "path",
  options_select: "options",
  options_buttons: "options",
  entity_reference_autocomplete: "reference",
  entity_reference_autocomplete_tags: "reference",
  image_image: "files",
  file_generic: "files",
};

/** Kinds that edit the whole item list; the others edit one item and repeat for multi-value fields. */
export const MULTI_KINDS = new Set(["options", "reference", "files"]);

export const widgetKind = (field) => WIDGET_KINDS[field.widget] ?? null;
export const isMultiKind = (kind) => MULTI_KINDS.has(kind);
export const maxItems = (field) => (field.cardinality === -1 ? Infinity : field.cardinality);

const pad = (n) => String(n).padStart(2, "0");

/** ISO date -> value for <input type="datetime-local">, in the browser's time zone. */
export function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null);
// Drupal keeps date-and-time field values in UTC, without an offset.
export const utcToLocalInput = (value) => (value ? toLocalInput(`${value}Z`) : "");
export const localInputToUtc = (value) => (value ? new Date(value).toISOString().slice(0, 19) : null);

// Drupal stores site paths as "internal:/about"; people type "/about".
export const linkShown = (uri) => (uri ?? "").replace(/^internal:/, "");
export function linkStored(value) {
  const v = value.trim();
  return v.startsWith("/") ? `internal:${v}` : v;
}
/** 0 hidden, 1 optional, 2 required. */
export const linkTitleMode = (field) => field.settings.title ?? 1;

export const isOn = (item) => item?.value === true || Number(item?.value) === 1;

export const numberStep = (field) => (field.type === "integer" ? 1 : field.settings.scale ? 10 ** -field.settings.scale : "any");

export function allowedFormats(field, form) {
  return field.allowed_formats?.length ? form.formats.filter((f) => field.allowed_formats.includes(f.id)) : form.formats;
}
export function currentFormat(field, form, item) {
  const allowed = allowedFormats(field, form);
  return item?.format ?? allowed.find((f) => f.id === "basic_html")?.id ?? allowed[0]?.id;
}
export const isRichFormat = (format) => /html/.test(format ?? "");

export function pathItem(field, item, alias) {
  // A typed alias replaces any automatic (Pathauto) one.
  return { ...item, alias, ...(field.properties.includes("pathauto") ? { pathauto: 0 } : {}) };
}

export const optionKey = (field, option) => (field.relationship ? option.id : String(option.value));
export const optionItem = (field, option) => (field.relationship ? { type: option.type, id: option.id, label: option.label } : { value: option.value });
export const selectedKeys = (field, items) => new Set(items.map((i) => optionKey(field, i)));

/** New item list after ticking or unticking an option (radio: replaces the selection). */
export function chooseOption(field, items, option, on) {
  if (field.cardinality === 1) return option && on !== false ? [optionItem(field, option)] : [];
  const key = optionKey(field, option);
  const rest = items.filter((i) => optionKey(field, i) !== key);
  return on ? [...rest, optionItem(field, option)] : rest;
}
/** New item list from a <select>'s selected values. */
export function itemsFromKeys(field, keys) {
  return (field.options ?? []).filter((o) => keys.includes(optionKey(field, o))).map((o) => optionItem(field, o));
}

export function addReference(field, items, result) {
  const ref = { type: result.type, id: result.id, label: result.label };
  return field.cardinality === 1 ? [ref] : [...items.filter((i) => i.id !== result.id), ref];
}
export const referenceFull = (field, items) => field.cardinality !== 1 && items.length >= maxItems(field);

export const fileAccept = (field) => (field.settings.file_extensions || "").split(/\s+/).filter(Boolean).map((e) => `.${e}`).join(",");
export const fileRoom = (field, items) => items.length < maxItems(field);
export const setItemMeta = (items, index, patch) => items.map((item, n) => (n === index ? { ...item, meta: { ...item.meta, ...patch } } : item));

/** Rich text toolbar; `cmd` and `arg` go to document.execCommand. */
export const RICH_TOOLS = [
  { label: "Bold", icon: "B", cmd: "bold", className: "tb-bold" },
  { label: "Italic", icon: "I", cmd: "italic", className: "tb-italic" },
  { sep: true },
  { label: "Heading", icon: "H2", cmd: "formatBlock", arg: "h2" },
  { label: "Subheading", icon: "H3", cmd: "formatBlock", arg: "h3" },
  { label: "Paragraph", icon: "¶", cmd: "formatBlock", arg: "p" },
  { sep: true },
  { label: "Bulleted list", icon: "•≡", cmd: "insertUnorderedList" },
  { label: "Numbered list", icon: "1≡", cmd: "insertOrderedList" },
  { label: "Quote", icon: "❝", cmd: "formatBlock", arg: "blockquote" },
  { sep: true },
  { label: "Link", icon: "Link", cmd: "createLink" },
  { label: "Remove link", icon: "Unlink", cmd: "unlink" },
];

/** Applies a toolbar command to the focused editor. Returns false if cancelled. */
export function applyRichTool(tool, editor) {
  editor?.focus();
  let arg = tool.arg;
  if (tool.cmd === "createLink") {
    arg = window.prompt("Link address", "https://");
    if (!arg) return false;
  }
  document.execCommand(tool.cmd, false, arg);
  return true;
}
export const richTextFocus = () => document.execCommand("defaultParagraphSeparator", false, "p");

export const contentDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
