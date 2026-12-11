// Turns form state into a JSON:API document, in the shapes the form schema
// from /api/editor/form describes (attribute or relationship, bare value or object).

import { widgetKind } from "./widgets.js";

const TIMESTAMP_TYPES = ["created", "changed", "timestamp"];
const TEXT_TYPES = ["text", "text_long", "text_with_summary"];

/** "2026-12-11T09:30:00+00:00": RFC 3339, which Drupal's timestamp normalizer accepts. */
export function toRfc3339(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().replace(/\.\d{3}Z$/, "+00:00");
}

export function isEmptyItem(field, item) {
  if (!item) return true;
  if (field.relationship) return !item.id;
  if (field.type === "boolean") return item.value === undefined || item.value === null;
  if (field.type === "link") return !item.uri;
  if (field.type === "path") return false;
  const main = field.properties.includes("value") ? "value" : field.properties[0];
  return item[main] === undefined || item[main] === null || item[main] === "";
}

function attributeValue(field, item) {
  const out = {};
  for (const key of field.properties) if (item[key] !== undefined) out[key] = item[key];
  if (TIMESTAMP_TYPES.includes(field.type) && out.value) out.value = toRfc3339(out.value);
  if (field.type === "boolean") out.value = Boolean(Number(out.value)) || out.value === true;
  if (TEXT_TYPES.includes(field.type) && typeof out.value === "string") out.value = cleanHtml(out.value);
  return field.scalar ? (out[field.properties[0]] ?? null) : out;
}

export function buildDocument(form, values, id) {
  const attributes = {};
  const relationships = {};
  for (const field of form.fields) {
    if (field.problem || !widgetKind(field)) continue; // Not editable here: leave Drupal's value alone.
    const items = (values[field.name] ?? []).filter((item) => !isEmptyItem(field, item));
    const single = field.cardinality === 1;
    if (field.relationship) {
      const data = items.map((i) => ({ type: i.type, id: i.id, ...(i.meta && Object.keys(i.meta).length ? { meta: i.meta } : {}) }));
      relationships[field.public] = { data: single ? (data[0] ?? null) : data };
    } else {
      const data = items.map((i) => attributeValue(field, i));
      attributes[field.public] = single ? (data[0] ?? null) : data;
    }
  }
  return { data: { type: form.jsonapi_type, ...(id ? { id } : {}), attributes, relationships } };
}

/** Checks Drupal would also make, so people see them before saving. */
export function validate(form, values) {
  const errors = {};
  for (const field of form.fields) {
    if (!widgetKind(field)) continue;
    const items = (values[field.name] ?? []).filter((item) => !isEmptyItem(field, item));
    if (field.required && items.length === 0 && field.type !== "boolean") errors[field.name] = `${field.label} is required.`;
    if (field.type === "image" && field.settings.alt_field_required && items.some((i) => !i.meta?.alt?.trim())) {
      errors[field.name] = "Add alternative text, so people using screen readers know what the image shows.";
    }
    if (field.type === "path" && items[0]?.alias && !items[0].alias.startsWith("/")) errors[field.name] = 'The URL alias must start with "/".';
  }
  return errors;
}

/** Maps JSON:API's error pointers ("/data/attributes/title/value") back to fields. */
export function mapServerErrors(form, apiErrors) {
  const byPublic = Object.fromEntries(form.fields.map((f) => [f.public, f.name]));
  const fieldErrors = {};
  const general = [];
  for (const e of apiErrors) {
    const m = e.source?.pointer?.match(/^\/data\/(?:attributes|relationships)\/([^/]+)/);
    const name = m && byPublic[m[1]];
    const text = (e.detail || e.title || "").replace(/^[\w.]+(\.\d+)?(\.\w+)?: /, "");
    if (name) fieldErrors[name] = text;
    else general.push(text);
  }
  return { fieldErrors, general };
}

const BLOCKS = new Set(["P", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "LI", "BLOCKQUOTE", "PRE", "TABLE", "FIGURE", "HR", "DL"]);

/** Cleans browser editing markup into what Drupal's text formats expect. */
export function cleanHtml(html) {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const rename = (selector, tag) =>
    doc.body.querySelectorAll(selector).forEach((el) => {
      const replacement = doc.createElement(tag);
      replacement.append(...el.childNodes);
      el.replaceWith(replacement);
    });
  rename("b", "strong");
  rename("i", "em");
  rename("div", "p");
  doc.body.querySelectorAll("span, font").forEach((el) => el.replaceWith(...el.childNodes));
  doc.body.querySelectorAll("[style]").forEach((el) => el.removeAttribute("style"));
  // Wrap loose top-level text and inline elements in paragraphs.
  let paragraph = null;
  for (const node of [...doc.body.childNodes]) {
    const isBlock = node.nodeType === 1 && BLOCKS.has(node.nodeName);
    if (isBlock) {
      paragraph = null;
      continue;
    }
    if (node.nodeType === 3 && !node.textContent.trim() && !paragraph) {
      node.remove();
      continue;
    }
    if (!paragraph) {
      paragraph = doc.createElement("p");
      node.before(paragraph);
    }
    paragraph.append(node);
  }
  doc.body.querySelectorAll("p").forEach((p) => {
    if (!p.textContent.trim() && !p.querySelector("img")) p.remove();
  });
  return doc.body.innerHTML.trim();
}
