import { useEffect, useRef, useState } from "react";
import RichText from "./RichText.jsx";
import { searchReferences, uploadFile } from "../lib/api.js";
import * as w from "../lib/widgets.js";

// Each widget "kind" (see lib/widgets.js) gets a component. Single-item kinds edit
// one item and are repeated for multi-value fields; multi kinds edit the whole list.

function TextInput({ id, field, item, setItem, type = "text" }) {
  return (
    <input id={id} type={type} value={item.value ?? ""} maxLength={field.settings.max_length || undefined}
      placeholder={field.widget_settings.placeholder || undefined} required={field.required}
      onChange={(e) => setItem({ ...item, value: e.target.value })} />
  );
}

function TextArea({ id, field, item, setItem }) {
  return (
    <textarea id={id} rows={field.widget_settings.rows || 4} value={item.value ?? ""} placeholder={field.widget_settings.placeholder || undefined}
      onChange={(e) => setItem({ ...item, value: e.target.value })} />
  );
}

function FormattedText({ id, field, form, item, setItem }) {
  const allowed = w.allowedFormats(field, form);
  const format = w.currentFormat(field, form, item);
  const [showSummary, setShowSummary] = useState(Boolean(item.summary) || field.widget_settings.show_summary);
  const set = (patch) => setItem({ ...item, format, ...patch });

  if (field.widget === "text_textfield") return <input id={id} type="text" value={item.value ?? ""} onChange={(e) => set({ value: e.target.value })} />;
  return (
    <div className="formatted">
      {field.widget === "text_textarea_with_summary" &&
        (showSummary ? (
          <div className="summary">
            <label className="sub-label" htmlFor={`${id}-summary`}>Summary</label>
            <textarea id={`${id}-summary`} rows={field.widget_settings.summary_rows || 2} value={item.summary ?? ""}
              placeholder="Shown in listings. Leave empty to use the start of the text." onChange={(e) => set({ summary: e.target.value })} />
          </div>
        ) : (
          <button type="button" className="link-btn" onClick={() => setShowSummary(true)}>Add a summary</button>
        ))}
      {w.isRichFormat(format) ? (
        <RichText id={id} label={field.label} value={item.value ?? ""} onChange={(value) => set({ value })} />
      ) : (
        <textarea id={id} rows={field.widget_settings.rows || 8} value={item.value ?? ""} onChange={(e) => set({ value: e.target.value })} />
      )}
      {allowed.length > 1 && (
        <div className="format-row">
          <label htmlFor={`${id}-format`}>Text format</label>
          <select id={`${id}-format`} value={format} onChange={(e) => set({ format: e.target.value })}>
            {allowed.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}

function Toggle({ id, field, item, setItem }) {
  return (
    <label className="toggle" htmlFor={id}>
      <input id={id} type="checkbox" role="switch" checked={w.isOn(item)} onChange={(e) => setItem({ ...item, value: e.target.checked })} />
      <span className="toggle-track" aria-hidden="true"><span className="toggle-thumb" /></span>
      <span className="toggle-label">{field.label}</span>
    </label>
  );
}

function NumberInput({ id, field, item, setItem }) {
  return (
    <div className="affix">
      {field.settings.prefix && <span>{field.settings.prefix}</span>}
      <input id={id} type="number" step={w.numberStep(field)} min={field.settings.min ?? undefined} max={field.settings.max ?? undefined} value={item.value ?? ""}
        onChange={(e) => setItem({ ...item, value: e.target.value === "" ? null : Number(e.target.value) })} />
      {field.settings.suffix && <span>{field.settings.suffix}</span>}
    </div>
  );
}

function LinkInput({ id, field, item, setItem }) {
  const mode = w.linkTitleMode(field);
  return (
    <div className="link-input">
      <input id={id} type="text" inputMode="url" placeholder="https://example.com or /about" value={w.linkShown(item.uri)}
        onChange={(e) => setItem({ ...item, uri: w.linkStored(e.target.value) })} />
      {mode !== 0 && (
        <input type="text" aria-label={`${field.label} link text`} placeholder={mode === 2 ? "Link text (required)" : "Link text"} value={item.title ?? ""}
          onChange={(e) => setItem({ ...item, title: e.target.value })} />
      )}
    </div>
  );
}

function Timestamp({ id, item, setItem }) {
  return <input id={id} type="datetime-local" value={w.toLocalInput(item.value)} onChange={(e) => setItem({ ...item, value: w.fromLocalInput(e.target.value) })} />;
}

function DateInput({ id, field, item, setItem }) {
  if (field.settings.datetime_type === "date") {
    return <input id={id} type="date" value={item.value ?? ""} onChange={(e) => setItem({ ...item, value: e.target.value || null })} />;
  }
  return <input id={id} type="datetime-local" value={w.utcToLocalInput(item.value)} onChange={(e) => setItem({ ...item, value: w.localInputToUtc(e.target.value) })} />;
}

function PathInput({ id, field, item, setItem }) {
  return (
    <input id={id} type="text" placeholder="/about-us" value={item.alias ?? ""}
      onChange={(e) => setItem(w.pathItem(field, item, e.target.value.trim()))}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v && !v.startsWith("/")) setItem({ ...item, alias: `/${v}` });
      }} />
  );
}

function Options({ id, field, items, setItems }) {
  const options = field.options ?? [];
  const multiple = field.cardinality !== 1;
  const selected = w.selectedKeys(field, items);
  if (field.widget === "options_select") {
    return (
      <select id={id} multiple={multiple} value={multiple ? [...selected] : ([...selected][0] ?? "")}
        onChange={(e) => setItems(w.itemsFromKeys(field, [...e.target.selectedOptions].map((o) => o.value)))}>
        {!multiple && <option value="">{field.required ? "Choose…" : "None"}</option>}
        {options.map((o) => <option key={w.optionKey(field, o)} value={w.optionKey(field, o)}>{o.label}</option>)}
      </select>
    );
  }
  return (
    <div className="choices" role={multiple ? "group" : "radiogroup"} aria-labelledby={`${id}-label`}>
      {!multiple && !field.required && (
        <label className="choice"><input type="radio" name={id} checked={selected.size === 0} onChange={() => setItems([])} /> None</label>
      )}
      {options.map((o) => (
        <label key={w.optionKey(field, o)} className="choice">
          <input type={multiple ? "checkbox" : "radio"} name={id} checked={selected.has(w.optionKey(field, o))}
            onChange={(e) => setItems(w.chooseOption(field, items, o, e.target.checked))} />
          {o.label}
        </label>
      ))}
    </div>
  );
}

function ReferencePicker({ id, field, items, setItems }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => searchReferences(field.autocomplete, q).then(setResults).catch(() => setResults([])), 200);
    return () => clearTimeout(t);
  }, [q, open, field.autocomplete]);

  const pick = (r) => {
    setItems(w.addReference(field, items, r));
    setQ("");
    setOpen(false);
  };

  return (
    <div className="picker">
      {items.length > 0 && (
        <ul className="chips">
          {items.map((i) => (
            <li key={i.id} className="chip">
              {i.label}
              <button type="button" aria-label={`Remove ${i.label}`} onClick={() => setItems(items.filter((x) => x.id !== i.id))}>×</button>
            </li>
          ))}
        </ul>
      )}
      {!w.referenceFull(field, items) && (
        <div className="picker-search">
          <input id={id} type="search" autoComplete="off" placeholder={field.cardinality !== 1 || items.length === 0 ? "Search…" : "Search to replace…"} value={q}
            onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onChange={(e) => setQ(e.target.value)} />
          {open && results.length > 0 && (
            <ul className="picker-results" role="listbox">
              {results.map((r) => (
                <li key={r.id}><button type="button" role="option" aria-selected="false" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(r)}>{r.label}</button></li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function Files({ id, field, form, items, setItems }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const input = useRef(null);
  const isImage = field.type === "image";

  const upload = async (fileList) => {
    setError(null);
    setBusy(true);
    try {
      const added = [];
      for (const file of fileList) added.push(await uploadFile(form, field, file));
      setItems(field.cardinality === 1 ? added.slice(0, 1) : [...items, ...added]);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const setMeta = (i, patch) => setItems(w.setItemMeta(items, i, patch));

  return (
    <div className="files">
      {items.map((item, i) => (
        <div key={item.id} className="file-item">
          {isImage && item.url ? <img src={item.url} alt="" className="file-thumb" /> : <span className="file-icon" aria-hidden="true">▤</span>}
          <div className="file-meta">
            <span className="file-name">{item.label}</span>
            {isImage && field.settings.alt_field !== false && (
              <input type="text" aria-label="Alternative text" placeholder={`Alternative text${field.settings.alt_field_required ? " (required)" : ""}`}
                value={item.meta?.alt ?? ""} onChange={(e) => setMeta(i, { alt: e.target.value })} />
            )}
            {isImage && field.settings.title_field && (
              <input type="text" aria-label="Image title" placeholder="Title" value={item.meta?.title ?? ""} onChange={(e) => setMeta(i, { title: e.target.value })} />
            )}
            {!isImage && field.settings.description_field && (
              <input type="text" aria-label="File description" placeholder="Description" value={item.meta?.description ?? ""} onChange={(e) => setMeta(i, { description: e.target.value })} />
            )}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setItems(items.filter((_, n) => n !== i))}>Remove</button>
        </div>
      ))}
      {w.fileRoom(field, items) && (
        <label className={`dropzone${busy ? " is-busy" : ""}`} htmlFor={id} onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files.length) upload([...e.dataTransfer.files]); }}>
          <input ref={input} id={id} type="file" accept={w.fileAccept(field) || undefined} multiple={field.cardinality !== 1} onChange={(e) => upload([...e.target.files])} hidden />
          <strong>{busy ? "Uploading…" : isImage ? "Drop an image or choose a file" : "Drop a file or choose one"}</strong>
          {field.settings.file_extensions && <span>{field.settings.file_extensions}{field.settings.max_filesize ? ` · up to ${field.settings.max_filesize}` : ""}</span>}
        </label>
      )}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

const COMPONENTS = {
  text: TextInput,
  textarea: TextArea,
  formatted: FormattedText,
  toggle: Toggle,
  number: NumberInput,
  email: (p) => <TextInput {...p} type="email" />,
  tel: (p) => <TextInput {...p} type="tel" />,
  url: (p) => <TextInput {...p} type="url" />,
  link: LinkInput,
  timestamp: Timestamp,
  date: DateInput,
  path: PathInput,
  options: Options,
  reference: ReferencePicker,
  files: Files,
};

export function Field({ field, form, items, setItems, error }) {
  const id = `field-${field.name}`;
  const kind = w.widgetKind(field);
  const W = kind && COMPONENTS[kind];

  let control;
  if (!W) {
    control = (
      <p className="field-note">
        This field uses Drupal's <code>{field.widget}</code> widget, which this app can't edit yet. Its value is kept; change it in Drupal.
      </p>
    );
  } else if (w.isMultiKind(kind)) {
    control = <W id={id} field={field} form={form} items={items} setItems={setItems} />;
  } else if (field.cardinality === 1) {
    control = <W id={id} field={field} form={form} item={items[0] ?? {}} setItem={(item) => setItems([item])} />;
  } else {
    const rows = items.length ? items : [{}];
    control = (
      <div className="multi">
        {rows.map((item, i) => (
          <div key={i} className="multi-row">
            <W id={i === 0 ? id : `${id}-${i}`} field={field} form={form} item={item} setItem={(next) => setItems(rows.map((x, n) => (n === i ? next : x)))} />
            {rows.length > 1 && <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove item ${i + 1}`} onClick={() => setItems(rows.filter((_, n) => n !== i))}>Remove</button>}
          </div>
        ))}
        {rows.length < w.maxItems(field) && <button type="button" className="link-btn" onClick={() => setItems([...rows, {}])}>Add another item</button>}
      </div>
    );
  }

  return (
    <div className={`field field-${field.type}${error ? " has-error" : ""}`}>
      {kind !== "toggle" && (
        <label className="field-label" id={`${id}-label`} htmlFor={id}>
          {field.label}
          {field.required && <span className="req" title="Required"> *</span>}
        </label>
      )}
      {control}
      {field.problem && <p className="field-note">{field.problem}</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
      {field.description && <p className="field-help">{field.description}</p>}
    </div>
  );
}
