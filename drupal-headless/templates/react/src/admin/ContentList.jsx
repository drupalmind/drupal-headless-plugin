import { useEffect, useRef, useState } from "react";
import { Link, navigate } from "../router.jsx";
import { notify } from "../toast.jsx";
import { deleteNode, listContent } from "../lib/api.js";
import { useAuth } from "./auth.jsx";

import { contentDate as dateFormat } from "../lib/widgets.js";

export default function ContentList() {
  const { me } = useAuth();
  const [filters, setFilters] = useState({ q: "", type: "", status: "", page: 0 });
  const [search, setSearch] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [adding, setAdding] = useState(false);
  const addMenu = useRef(null);
  const creatable = (me?.types ?? []).filter((t) => t.create);

  const load = () => listContent(filters).then((d) => { setData(d); setError(null); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [filters]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => (f.q === search ? f : { ...f, q: search, page: 0 })), 250);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => {
    if (!adding) return;
    const close = (e) => { if (!addMenu.current?.contains(e.target)) setAdding(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [adding]);

  const remove = async (row) => {
    try {
      await deleteNode(row.type, row.id);
      notify(`Deleted “${row.title}”`);
      setConfirming(null);
      load();
    } catch (e) {
      notify(e.message, "danger");
    }
  };

  const pages = data ? Math.ceil(data.total / data.page_size) : 0;
  const filtered = filters.q || filters.type || filters.status;

  return (
    <section className="content-page">
      <div className="page-head">
        <div>
          <h1>Content</h1>
          <p className="muted">{data ? `${data.total} item${data.total === 1 ? "" : "s"}` : " "}</p>
        </div>
        {creatable.length > 0 && (
          <div className="menu-wrap" ref={addMenu}>
            <button type="button" className="btn btn-primary" aria-expanded={adding} aria-haspopup="menu" onClick={() => (creatable.length === 1 ? navigate(`/admin/content/add/${creatable[0].id}`) : setAdding((a) => !a))}>
              + Add content
            </button>
            {adding && (
              <div className="menu" role="menu">
                {creatable.map((t) => (
                  <Link key={t.id} role="menuitem" to={`/admin/content/add/${t.id}`} className="menu-item">
                    <strong>{t.label}</strong>
                    {t.description && <span>{t.description}</span>}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="filters" role="search">
        <input type="search" placeholder="Search titles" aria-label="Search titles" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Content type" value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value, page: 0 })}>
          <option value="">All types</option>
          {(me?.types ?? []).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <select aria-label="Status" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 0 })}>
          <option value="">Any status</option>
          <option value="1">Published</option>
          <option value="0">Unpublished</option>
        </select>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="table-card">
        <table className="content-table">
          <thead>
            <tr><th>Title</th><th>Type</th><th>Author</th><th>Status</th><th>Updated</th><th><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {!data && !error && <tr><td colSpan={6} className="empty">Loading…</td></tr>}
            {data?.rows.length === 0 && (
              <tr><td colSpan={6} className="empty">
                {filtered ? "Nothing matches these filters." : creatable.length ? "Create your first piece of content with Add content." : "There's no content you can see yet."}
              </td></tr>
            )}
            {data?.rows.map((row) => (
              <tr key={row.id}>
                <td className="col-title">
                  {row.can_update ? <Link to={`/admin/content/${row.type}/${row.id}`}>{row.title}</Link> : <span>{row.title}</span>}
                </td>
                <td>{row.type_label}</td>
                <td>{row.author}</td>
                <td><span className={`badge ${row.status ? "badge-success" : "badge-warning"}`}>{row.status ? "Published" : "Unpublished"}</span></td>
                <td className="muted nowrap">{dateFormat.format(new Date(row.changed))}</td>
                <td className="col-actions">
                  {confirming === row.id ? (
                    <span className="confirm">
                      Delete?
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(row)}>Delete</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirming(null)}>Cancel</button>
                    </span>
                  ) : (
                    <>
                      {row.can_update && <Link className="btn btn-secondary btn-sm" to={`/admin/content/${row.type}/${row.id}`}>Edit</Link>}
                      {row.can_delete && <button type="button" className="btn btn-ghost btn-sm btn-danger-text" onClick={() => setConfirming(row.id)}>Delete</button>}
                      {!row.can_update && !row.can_delete && <span className="muted small">View only</span>}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <nav className="pager" aria-label="Pages">
          <button type="button" className="btn btn-secondary btn-sm" disabled={filters.page === 0} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>Previous</button>
          <span className="muted">Page {filters.page + 1} of {pages}</span>
          <button type="button" className="btn btn-secondary btn-sm" disabled={filters.page + 1 >= pages} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>Next</button>
        </nav>
      )}
    </section>
  );
}
