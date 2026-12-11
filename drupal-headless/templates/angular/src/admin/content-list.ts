import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from "@angular/core";
import { me } from "../auth";
import type { ContentPage, ContentRow } from "../lib/editor";
import { deleteNode, listContent } from "../lib/api.js";
import { navigate, notify } from "../lib/app.js";
import { contentDate } from "../lib/widgets.js";
import { AppLink } from "../shared/link";

interface Filters { q: string; type: string; status: string; page: number }

@Component({
  selector: "app-content-list",
  imports: [AppLink],
  template: `
    <section class="content-page">
      <div class="page-head">
        <div>
          <h1>Content</h1>
          <p class="muted">{{ data() ? data()!.total + " item" + (data()!.total === 1 ? "" : "s") : " " }}</p>
        </div>
        @if (creatable().length) {
          <div #addMenu class="menu-wrap">
            <button type="button" class="btn btn-primary" [attr.aria-expanded]="adding()" aria-haspopup="menu" (click)="add()">+ Add content</button>
            @if (adding()) {
              <div class="menu" role="menu">
                @for (t of creatable(); track t.id) {
                  <a role="menuitem" [appLink]="'/admin/content/add/' + t.id" class="menu-item">
                    <strong>{{ t.label }}</strong>
                    @if (t.description) { <span>{{ t.description }}</span> }
                  </a>
                }
              </div>
            }
          </div>
        }
      </div>

      <div class="filters" role="search">
        <input #q type="search" placeholder="Search titles" aria-label="Search titles" (input)="search(q.value)" />
        <select #type aria-label="Content type" (change)="filter({ type: type.value })">
          <option value="">All types</option>
          @for (t of types(); track t.id) { <option [value]="t.id">{{ t.label }}</option> }
        </select>
        <select #status aria-label="Status" (change)="filter({ status: status.value })">
          <option value="">Any status</option>
          <option value="1">Published</option>
          <option value="0">Unpublished</option>
        </select>
      </div>

      @if (error()) { <div class="alert alert-danger">{{ error() }}</div> }

      <div class="table-card">
        <table class="content-table">
          <thead>
            <tr><th>Title</th><th>Type</th><th>Author</th><th>Status</th><th>Updated</th><th><span class="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            @if (!data() && !error()) {
              <tr><td colspan="6" class="empty">Loading…</td></tr>
            } @else if (data() && data()!.rows.length === 0) {
              <tr><td colspan="6" class="empty">{{ emptyText() }}</td></tr>
            }
            @for (row of data()?.rows ?? []; track row.id) {
              <tr>
                <td class="col-title">
                  @if (row.can_update) {
                    <a [appLink]="'/admin/content/' + row.type + '/' + row.id">{{ row.title }}</a>
                  } @else {
                    <span>{{ row.title }}</span>
                  }
                </td>
                <td>{{ row.type_label }}</td>
                <td>{{ row.author }}</td>
                <td><span [class]="'badge ' + (row.status ? 'badge-success' : 'badge-warning')">{{ row.status ? "Published" : "Unpublished" }}</span></td>
                <td class="muted nowrap">{{ date(row.changed) }}</td>
                <td class="col-actions">
                  @if (confirming() === row.id) {
                    <span class="confirm">
                      Delete?
                      <button type="button" class="btn btn-danger btn-sm" (click)="remove(row)">Delete</button>
                      <button type="button" class="btn btn-ghost btn-sm" (click)="confirming.set(null)">Cancel</button>
                    </span>
                  } @else {
                    @if (row.can_update) {
                      <a class="btn btn-secondary btn-sm" [appLink]="'/admin/content/' + row.type + '/' + row.id">Edit</a>
                    }
                    @if (row.can_delete) {
                      <button type="button" class="btn btn-ghost btn-sm btn-danger-text" (click)="confirming.set(row.id)">Delete</button>
                    }
                    @if (!row.can_update && !row.can_delete) { <span class="muted small">View only</span> }
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      @if (pages() > 1) {
        <nav class="pager" aria-label="Pages">
          <button type="button" class="btn btn-secondary btn-sm" [disabled]="filters().page === 0" (click)="filter({ page: filters().page - 1 }, false)">Previous</button>
          <span class="muted">Page {{ filters().page + 1 }} of {{ pages() }}</span>
          <button type="button" class="btn btn-secondary btn-sm" [disabled]="filters().page + 1 >= pages()" (click)="filter({ page: filters().page + 1 }, false)">Next</button>
        </nav>
      }
    </section>
  `,
})
export class ContentList {
  protected readonly filters = signal<Filters>({ q: "", type: "", status: "", page: 0 });
  protected readonly data = signal<ContentPage | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly confirming = signal<string | null>(null);
  protected readonly adding = signal(false);
  protected readonly types = computed(() => me()?.types ?? []);
  protected readonly creatable = computed(() => this.types().filter((t) => t.create));
  protected readonly pages = computed(() => {
    const d = this.data();
    return d ? Math.ceil(d.total / d.page_size) : 0;
  });
  protected readonly emptyText = computed(() => {
    const f = this.filters();
    if (f.q || f.type || f.status) return "Nothing matches these filters.";
    return this.creatable().length ? "Create your first piece of content with Add content." : "There's no content you can see yet.";
  });
  private readonly addMenu = viewChild<ElementRef<HTMLElement>>("addMenu");
  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      this.filters();
      this.load();
    });
    const closeMenu = (e: MouseEvent) => {
      if (!this.addMenu()?.nativeElement.contains(e.target as Node)) this.adding.set(false);
    };
    document.addEventListener("mousedown", closeMenu);
    inject(DestroyRef).onDestroy(() => document.removeEventListener("mousedown", closeMenu));
  }

  load() {
    listContent({ ...this.filters() })
      .then((d) => {
        this.data.set(d);
        this.error.set(null);
      })
      .catch((e: Error) => this.error.set(e.message));
  }

  /** Changes filters; any change but paging goes back to the first page. */
  filter(patch: Partial<Filters>, resetPage = true) {
    this.filters.update((f) => ({ ...f, ...patch, ...(resetPage ? { page: 0 } : {}) }));
  }

  search(q: string) {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.filters().q !== q && this.filter({ q }), 250);
  }

  add() {
    const types = this.creatable();
    if (types.length === 1) navigate(`/admin/content/add/${types[0].id}`);
    else this.adding.update((a) => !a);
  }

  date(iso: string) {
    return contentDate.format(new Date(iso));
  }

  async remove(row: ContentRow) {
    try {
      await deleteNode(row.type, row.id);
      notify(`Deleted “${row.title}”`);
      this.confirming.set(null);
      this.load();
    } catch (e) {
      notify((e as Error).message, "danger");
    }
  }
}
