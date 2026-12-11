import { Component } from "@angular/core";
import { me, signOut } from "../auth";
import { DRUPAL_URL, SITE_NAME } from "../config";
import { roleLabel } from "../lib/app.js";
import { AppLink } from "../shared/link";

@Component({
  selector: "app-admin-shell",
  imports: [AppLink],
  template: `
    <div class="admin">
      <header class="admin-bar">
        <a appLink="/admin/content" class="admin-brand">{{ siteName }}</a>
        <nav class="admin-nav" aria-label="Admin">
          <a appLink="/admin/content" class="is-active">Content</a>
          <a appLink="/">View site</a>
          @if (me()?.can?.drupal_admin && drupalUrl) {
            <a [href]="drupalUrl + '/admin'" target="_blank" rel="noreferrer" title="Users, roles and content types are managed in Drupal">Drupal admin ↗</a>
          }
        </nav>
        <div class="admin-user">
          <span class="admin-user-name">{{ me()?.name }}</span>
          <span class="badge badge-role">{{ roleLabel(me()) }}</span>
          <button type="button" class="btn btn-ghost btn-sm" (click)="signOut()">Sign out</button>
        </div>
      </header>
      <main class="admin-main"><ng-content /></main>
    </div>
  `,
})
export class AdminShell {
  protected readonly me = me;
  protected readonly signOut = signOut;
  protected readonly roleLabel = roleLabel;
  protected readonly siteName = SITE_NAME;
  protected readonly drupalUrl = DRUPAL_URL;
}
