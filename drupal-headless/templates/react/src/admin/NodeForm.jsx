import { useEffect, useState } from "react";
import { Link, navigate } from "../router.jsx";
import { notify } from "../toast.jsx";
import { deleteNode, getForm, saveNode } from "../lib/api.js";
import { buildDocument, mapServerErrors, validate } from "../lib/document.js";
import { Field } from "./fields.jsx";

export default function NodeForm({ bundle, id }) {
  const [form, setForm] = useState(null);
  const [values, setValues] = useState({});
  const [loadError, setLoadError] = useState(null);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState([]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let live = true;
    setForm(null);
    setLoadError(null);
    getForm(bundle, id)
      .then((f) => {
        if (!live) return;
        setForm(f);
        setValues(Object.fromEntries(f.fields.map((x) => [x.name, x.value])));
        setErrors({});
        setBanner([]);
        setDirty(false);
      })
      .catch((e) => live && setLoadError(e));
    return () => { live = false; };
  }, [bundle, id, version]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (loadError) {
    return (
      <section className="form-page">
        <div className="alert alert-danger">{loadError.message}</div>
        <Link to="/admin/content">Back to content</Link>
      </section>
    );
  }
  if (!form) return <section className="form-page"><p className="muted">Loading form…</p></section>;

  const setField = (name) => (items) => {
    setValues((v) => ({ ...v, [name]: items }));
    setErrors((e) => ({ ...e, [name]: undefined }));
    setBanner([]);
    setDirty(true);
  };

  const save = async (e) => {
    e.preventDefault();
    const local = validate(form, values);
    if (Object.keys(local).length) {
      setErrors(local);
      setBanner(["Fix the highlighted fields, then save again."]);
      document.querySelector(".has-error")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSaving(true);
    setBanner([]);
    try {
      const res = await saveNode(form, buildDocument(form, values, id), id);
      setDirty(false);
      const title = res.data.attributes.title;
      if (id) {
        notify(`Saved “${title}”`);
        setVersion((v) => v + 1);
      } else {
        notify(`${form.type.label} “${title}” created`);
        navigate(`/admin/content/${bundle}/${res.data.id}`, { replace: true });
      }
    } catch (err) {
      const { fieldErrors, general } = mapServerErrors(form, err.errors ?? []);
      setErrors(fieldErrors);
      setBanner(general.length ? general : Object.keys(fieldErrors).length ? ["Drupal didn't accept some fields. See the messages below."] : [err.message]);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    try {
      await deleteNode(bundle, id);
      notify(`Deleted “${form.entity.title}”`);
      navigate("/admin/content", { replace: true });
    } catch (err) {
      setBanner([err.message]);
      setConfirmDelete(false);
    }
  };

  const main = form.fields.filter((f) => f.region === "main");
  const meta = form.fields.filter((f) => f.region === "meta");
  const status = values.status?.[0]?.value;
  const published = status === undefined ? form.entity?.status : status === true || Number(status) === 1;
  const fieldProps = (f) => ({ field: f, form, items: values[f.name] ?? [], setItems: setField(f.name), error: errors[f.name] });

  return (
    <form className="form-page" onSubmit={save} noValidate>
      <div className="form-head">
        <Link to="/admin/content" className="back" aria-label="Back to content">←</Link>
        <div className="form-title">
          <span className="eyebrow">{id ? `Edit ${form.type.label.toLowerCase()}` : `New ${form.type.label.toLowerCase()}`}</span>
          <h1>{(id ? form.entity?.title : values.title?.[0]?.value) || `Untitled ${form.type.label.toLowerCase()}`}</h1>
        </div>
        <span className={`badge ${published ? "badge-success" : "badge-warning"}`}>{published ? "Published" : "Unpublished"}</span>
        {dirty && <span className="muted small">Unsaved changes</span>}
        <button className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
      </div>

      {banner.length > 0 && (
        <div className="alert alert-danger" role="alert">{banner.map((b, i) => <p key={i}>{b}</p>)}</div>
      )}

      <div className={`form-grid${meta.length ? "" : " no-sidebar"}`}>
        <div className="form-main card">{main.map((f) => <Field key={f.name} {...fieldProps(f)} />)}</div>
        {meta.length > 0 && (
          <aside className="form-side">
            <div className="card side-card">
              <h2>Publishing</h2>
              {meta.map((f) => <Field key={f.name} {...fieldProps(f)} />)}
              {form.entity && <p className="muted small">Last saved {new Date(form.entity.changed).toLocaleString()}</p>}
            </div>
            {form.skipped.length > 0 && (
              <div className="card side-card">
                <h2>Not editable here</h2>
                <p className="muted small">{form.skipped.map((s) => s.label).join(", ")}: these fields are disabled in JSON:API.</p>
              </div>
            )}
            {form.access.delete && (
              <div className="card side-card danger-zone">
                {confirmDelete ? (
                  <>
                    <p>Delete “{form.entity.title}”? This can't be undone.</p>
                    <div className="row-gap">
                      <button type="button" className="btn btn-danger btn-sm" onClick={remove}>Delete</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>Cancel</button>
                    </div>
                  </>
                ) : (
                  <button type="button" className="btn btn-ghost btn-sm btn-danger-text" onClick={() => setConfirmDelete(true)}>Delete this {form.type.label.toLowerCase()}</button>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </form>
  );
}
