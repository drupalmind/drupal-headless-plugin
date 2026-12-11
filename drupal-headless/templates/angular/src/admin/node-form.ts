import { Component, DestroyRef, computed, effect, inject, input, signal } from "@angular/core";
import type { EditorForm, Item } from "../lib/editor";
import { deleteNode, getForm, saveNode, type ApiError } from "../lib/api.js";
import { navigate, notify } from "../lib/app.js";
import { buildDocument, mapServerErrors, validate } from "../lib/document.js";
import { AppLink } from "../shared/link";
import { EditorField } from "./editor-field";

@Component({
  selector: "app-node-form",
  imports: [AppLink, EditorField],
  template: `
    @if (loadError()) {
      <section class="form-page">
        <div class="alert alert-danger">{{ loadError() }}</div>
        <a appLink="/admin/content">Back to content</a>
      </section>
    } @else if (form(); as f) {
      <form class="form-page" novalidate (submit)="save($event)">
        <div class="form-head">
          <a appLink="/admin/content" class="back" aria-label="Back to content">←</a>
          <div class="form-title">
            <span class="eyebrow">{{ (id() ? "Edit " : "New ") + f.type.label.toLowerCase() }}</span>
            <h1>{{ heading() }}</h1>
          </div>
          <span [class]="'badge ' + (published() ? 'badge-success' : 'badge-warning')">{{ published() ? "Published" : "Unpublished" }}</span>
          @if (dirty()) { <span class="muted small">Unsaved changes</span> }
          <button class="btn btn-primary" [disabled]="saving()">{{ saving() ? "Saving…" : "Save" }}</button>
        </div>

        @if (banner().length) {
          <div class="alert alert-danger" role="alert">
            @for (b of banner(); track $index) { <p>{{ b }}</p> }
          </div>
        }

        <div class="form-grid" [class.no-sidebar]="!meta().length">
          <div class="form-main card">
            @for (field of main(); track field.name) {
              <app-editor-field [field]="field" [form]="f" [items]="values()[field.name] ?? []" [error]="errors()[field.name]" (update)="setField(field.name, $event)" />
            }
          </div>
          @if (meta().length) {
            <aside class="form-side">
              <div class="card side-card">
                <h2>Publishing</h2>
                @for (field of meta(); track field.name) {
                  <app-editor-field [field]="field" [form]="f" [items]="values()[field.name] ?? []" [error]="errors()[field.name]" (update)="setField(field.name, $event)" />
                }
                @if (f.entity) { <p class="muted small">Last saved {{ localTime(f.entity.changed) }}</p> }
              </div>
              @if (f.skipped.length) {
                <div class="card side-card">
                  <h2>Not editable here</h2>
                  <p class="muted small">{{ skippedLabels() }}: these fields are disabled in JSON:API.</p>
                </div>
              }
              @if (f.access.delete) {
                <div class="card side-card danger-zone">
                  @if (confirmDelete()) {
                    <p>Delete “{{ f.entity?.title }}”? This can't be undone.</p>
                    <div class="row-gap">
                      <button type="button" class="btn btn-danger btn-sm" (click)="remove()">Delete</button>
                      <button type="button" class="btn btn-ghost btn-sm" (click)="confirmDelete.set(false)">Cancel</button>
                    </div>
                  } @else {
                    <button type="button" class="btn btn-ghost btn-sm btn-danger-text" (click)="confirmDelete.set(true)">Delete this {{ f.type.label.toLowerCase() }}</button>
                  }
                </div>
              }
            </aside>
          }
        </div>
      </form>
    } @else {
      <section class="form-page"><p class="muted">Loading form…</p></section>
    }
  `,
})
export class NodeForm {
  readonly bundle = input.required<string>();
  readonly id = input<string | undefined>(undefined);
  protected readonly form = signal<EditorForm | null>(null);
  protected readonly values = signal<Record<string, Item[]>>({});
  protected readonly loadError = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string | undefined>>({});
  protected readonly banner = signal<string[]>([]);
  protected readonly saving = signal(false);
  protected readonly dirty = signal(false);
  protected readonly confirmDelete = signal(false);

  protected readonly main = computed(() => this.form()?.fields.filter((f) => f.region === "main") ?? []);
  protected readonly meta = computed(() => this.form()?.fields.filter((f) => f.region === "meta") ?? []);
  protected readonly skippedLabels = computed(() => this.form()?.skipped.map((s) => s.label).join(", ") ?? "");
  protected readonly published = computed(() => {
    const status = this.values()["status"]?.[0]?.["value"];
    return status === undefined ? this.form()?.entity?.status : status === true || Number(status) === 1;
  });
  protected readonly heading = computed(() => {
    const f = this.form();
    const fallback = `Untitled ${f?.type.label.toLowerCase()}`;
    return (this.id() ? f?.entity?.title : this.values()["title"]?.[0]?.["value"]) || fallback;
  });

  constructor() {
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    effect(() => (this.dirty() ? window.addEventListener("beforeunload", warn) : window.removeEventListener("beforeunload", warn)));
    inject(DestroyRef).onDestroy(() => window.removeEventListener("beforeunload", warn));
  }

  ngOnInit() {
    this.load();
  }

  async load() {
    this.loadError.set(null);
    try {
      const f = await getForm(this.bundle(), this.id());
      this.values.set(Object.fromEntries(f.fields.map((x) => [x.name, x.value])));
      this.errors.set({});
      this.banner.set([]);
      this.dirty.set(false);
      this.form.set(f);
    } catch (e) {
      this.loadError.set((e as Error).message);
    }
  }

  setField(name: string, items: Item[]) {
    this.values.update((v) => ({ ...v, [name]: items }));
    this.errors.update((e) => ({ ...e, [name]: undefined }));
    this.banner.set([]);
    this.dirty.set(true);
  }

  localTime(iso: string) {
    return new Date(iso).toLocaleString();
  }

  async save(event: Event) {
    event.preventDefault();
    const form = this.form()!;
    const local = validate(form, this.values());
    if (Object.keys(local).length) {
      this.errors.set(local);
      this.banner.set(["Fix the highlighted fields, then save again."]);
      setTimeout(() => document.querySelector(".has-error")?.scrollIntoView({ behavior: "smooth", block: "center" }));
      return;
    }
    this.saving.set(true);
    this.banner.set([]);
    try {
      const res = await saveNode(form, buildDocument(form, this.values(), this.id()), this.id());
      this.dirty.set(false);
      const title = res.data.attributes.title;
      if (this.id()) {
        notify(`Saved “${title}”`);
        await this.load();
      } else {
        notify(`${form.type.label} “${title}” created`);
        navigate(`/admin/content/${this.bundle()}/${res.data.id}`, { replace: true });
      }
    } catch (err) {
      const e = err as ApiError;
      const { fieldErrors, general } = mapServerErrors(form, e.errors ?? []);
      this.errors.set(fieldErrors);
      this.banner.set(general.length ? general : Object.keys(fieldErrors).length ? ["Drupal didn't accept some fields. See the messages below."] : [e.message]);
    } finally {
      this.saving.set(false);
    }
  }

  async remove() {
    const form = this.form()!;
    try {
      await deleteNode(this.bundle(), this.id()!);
      notify(`Deleted “${form.entity?.title}”`);
      navigate("/admin/content", { replace: true });
    } catch (err) {
      this.banner.set([(err as Error).message]);
      this.confirmDelete.set(false);
    }
  }
}
