import { Component, DestroyRef, computed, inject, signal } from "@angular/core";
import { me } from "./auth";
import { adminRoute, currentPath, match, onNavigate } from "./lib/app.js";
import { AppLink } from "./shared/link";
import { Toaster } from "./shared/toaster";
import { AdminShell } from "./admin/admin-shell";
import { ContentList } from "./admin/content-list";
import { LoginPage } from "./admin/login-page";
import { NodeForm } from "./admin/node-form";
import { ArticlePage, HomePage, NotFound } from "./site/pages";

@Component({
  selector: "app-root",
  imports: [AppLink, Toaster, AdminShell, ContentList, LoginPage, NodeForm, HomePage, ArticlePage, NotFound],
  template: `
    @if (isAdmin()) {
      @let user = me();
      @if (user === undefined) {
        <div class="center-page muted">Loading…</div>
      } @else if (route().name === "login" || !user.authenticated) {
        <app-login-page [next]="route().name === 'login' ? '/admin/content' : path()" />
      } @else {
        <app-admin-shell>
          @if (!user.can?.overview) {
            <section class="empty-state">
              <h1>Your account can't manage content</h1>
              <p class="muted">
                You're signed in as {{ user.name }}, but your Drupal role doesn't include content permissions.
                Ask an administrator to give you the Content editor role.
              </p>
              <a appLink="/" class="btn btn-secondary">View site</a>
            </section>
          } @else {
            @let r = route();
            @if (r.name === "content") {
              <app-content-list />
            } @else if (r.name === "form") {
              <!-- A new form component for each node, so its state starts fresh. -->
              @for (key of [r.bundle + "/" + (r.id ?? "new")]; track key) {
                <app-node-form [bundle]="r.bundle" [id]="r.id" />
              }
            } @else {
              <app-not-found />
            }
          }
        </app-admin-shell>
      }
    } @else if (path() === "/") {
      <app-home-page />
    } @else if (article(); as a) {
      @for (key of [a.id]; track key) {
        <app-article-page [id]="a.id" />
      }
    } @else {
      <app-not-found />
    }
    <app-toaster />
  `,
})
export class AppComponent {
  protected readonly me = me;
  protected readonly path = signal(currentPath());
  protected readonly isAdmin = computed(() => this.path() === "/admin" || this.path().startsWith("/admin/"));
  protected readonly route = computed(() => adminRoute(this.path()));
  protected readonly article = computed(() => match("/articles/:id", this.path()));

  constructor() {
    inject(DestroyRef).onDestroy(onNavigate((p) => this.path.set(p)));
  }
}
