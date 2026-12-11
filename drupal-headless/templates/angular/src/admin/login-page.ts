import { Component, input, signal } from "@angular/core";
import { signIn } from "../auth";
import { SITE_NAME } from "../config";
import { navigate } from "../lib/app.js";
import type { ApiError } from "../lib/api.js";
import { AppLink } from "../shared/link";

@Component({
  selector: "app-login-page",
  imports: [AppLink],
  template: `
    <div class="login-page">
      <form class="login-card" novalidate (submit)="submit($event, name.value, pass.value)">
        <a appLink="/" class="login-brand">{{ siteName }}</a>
        <h1>Sign in to manage content</h1>
        <p class="muted">Use your Drupal account. What you can do here follows your Drupal role.</p>
        @if (error()) {
          <div class="alert alert-danger" role="alert">{{ error() }}</div>
        }
        <label class="field-label" for="login-name">Username</label>
        <input #name id="login-name" autocomplete="username" autofocus (input)="error.set(null)" />
        <label class="field-label" for="login-pass">Password</label>
        <input #pass id="login-pass" type="password" autocomplete="current-password" (input)="error.set(null)" />
        <button class="btn btn-primary btn-block" [disabled]="busy()">{{ busy() ? "Signing in…" : "Sign in" }}</button>
      </form>
    </div>
  `,
})
export class LoginPage {
  readonly next = input("/admin/content");
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly siteName = SITE_NAME;

  async submit(event: Event, name: string, pass: string) {
    event.preventDefault();
    if (!name.trim() || !pass) return this.error.set("Enter your username and password.");
    this.busy.set(true);
    this.error.set(null);
    try {
      await signIn(name.trim(), pass);
      navigate(this.next(), { replace: true });
    } catch (err) {
      const e = err as ApiError;
      this.error.set(e.status === 400 ? "That username and password don't match. Try again." : e.message);
    } finally {
      this.busy.set(false);
    }
  }
}
