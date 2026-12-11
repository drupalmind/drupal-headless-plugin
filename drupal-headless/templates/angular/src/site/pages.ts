import { Component, computed, input, signal } from "@angular/core";
import { me } from "../auth";
import { SITE_NAME } from "../config";
import { formatDate, getArticle, label, listArticles, type PublicArticle } from "../lib/content.js";
import { linkShown } from "../lib/widgets.js";
import { AppLink } from "../shared/link";

@Component({
  selector: "app-site-header",
  imports: [AppLink],
  template: `
    <header class="site-header">
      <div class="wrap site-header-inner">
        <a appLink="/" class="site-brand">{{ siteName }}</a>
        <nav class="site-nav">
          <a appLink="/">Articles</a>
          @if (me()?.authenticated) {
            <a appLink="/admin/content" class="btn btn-secondary btn-sm">Manage content</a>
          } @else {
            <a appLink="/admin/login" class="btn btn-secondary btn-sm">Sign in</a>
          }
        </nav>
      </div>
    </header>
  `,
})
export class SiteHeader {
  protected readonly me = me;
  protected readonly siteName = SITE_NAME;
}

@Component({
  selector: "app-site-footer",
  template: `<footer class="site-footer"><div class="wrap">Content from Drupal over JSON:API · Frontend in Angular</div></footer>`,
})
export class SiteFooter {}

@Component({
  selector: "app-home-page",
  imports: [AppLink, SiteHeader, SiteFooter],
  template: `
    <div class="site">
      <app-site-header />
      <main class="wrap">
        <section class="hero">
          <p class="eyebrow">Latest</p>
          <h1>Stories from the newsroom</h1>
          <p class="hero-lede">Written and edited in this app, stored and managed in Drupal.</p>
        </section>
        @if (error()) {
          <div class="alert alert-danger">{{ error() }}</div>
        } @else if (articles() === null) {
          <div class="grid">
            @for (i of [1, 2, 3]; track i) { <div class="card-skeleton"></div> }
          </div>
        } @else if (articles()!.length === 0) {
          <p class="muted">No articles yet. Sign in and create the first one.</p>
        }
        @if (lead(); as a) {
          <a [appLink]="'/articles/' + a.id" class="lead-card">
            @if (a.image) { <img [src]="a.image.url" [alt]="a.image.alt" /> }
            <div class="lead-body">
              @if (a.category) { <span class="tag">{{ label(a.category) }}</span> }
              <h2>{{ a.title }}</h2>
              @if (a.subtitle) { <p class="subtitle">{{ a.subtitle }}</p> }
              <p>{{ a.excerpt }}</p>
              <time [attr.datetime]="a.created">{{ formatDate(a.created) }}</time>
            </div>
          </a>
        }
        @if (rest().length) {
          <div class="grid">
            @for (a of rest(); track a.id) {
              <a [appLink]="'/articles/' + a.id" class="story-card">
                @if (a.image) {
                  <img [src]="a.image.url" [alt]="a.image.alt" />
                } @else {
                  <div class="story-placeholder" aria-hidden="true">{{ a.title.charAt(0) }}</div>
                }
                <div class="story-body">
                  @if (a.category) { <span class="tag">{{ label(a.category) }}</span> }
                  <h3>{{ a.title }}</h3>
                  <p>{{ a.subtitle || a.excerpt }}</p>
                  <time [attr.datetime]="a.created">{{ formatDate(a.created) }}</time>
                </div>
              </a>
            }
          </div>
        }
      </main>
      <app-site-footer />
    </div>
  `,
})
export class HomePage {
  protected readonly articles = signal<PublicArticle[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly lead = computed(() => this.articles()?.[0]);
  protected readonly rest = computed(() => this.articles()?.slice(1) ?? []);
  protected readonly label = label;
  protected readonly formatDate = formatDate;

  constructor() {
    listArticles()
      .then((a) => this.articles.set(a))
      .catch((e: Error) => this.error.set(e.message));
  }
}

@Component({
  selector: "app-article-page",
  imports: [AppLink, SiteHeader, SiteFooter],
  template: `
    <div class="site">
      <app-site-header />
      <main class="wrap article-wrap">
        <a appLink="/" class="back-link">← All articles</a>
        @if (error()) {
          <div class="alert alert-danger">{{ error() }}</div>
        } @else if (article(); as a) {
          <article class="article">
            @if (a.category) { <span class="tag">{{ label(a.category) }}</span> }
            <h1>{{ a.title }}</h1>
            @if (a.subtitle) { <p class="article-subtitle">{{ a.subtitle }}</p> }
            <div class="article-meta">
              <time [attr.datetime]="a.created">{{ formatDate(a.created) }}</time>
              @if (me()?.can?.overview) {
                <a [appLink]="'/admin/content/article/' + a.id" class="btn btn-secondary btn-sm">Edit</a>
              }
            </div>
            @if (a.image) { <img class="article-image" [src]="a.image.url" [alt]="a.image.alt" /> }
            <!-- Drupal filtered this HTML through the field's text format; Angular sanitizes it again. -->
            <div class="prose" [innerHTML]="a.body"></div>
            @if (a.link?.uri) {
              <p class="further">
                Further reading: <a [href]="linkShown(a.link!.uri)">{{ a.link!.title || linkShown(a.link!.uri) }}</a>
              </p>
            }
          </article>
        } @else {
          <p class="muted">Loading…</p>
        }
      </main>
      <app-site-footer />
    </div>
  `,
})
export class ArticlePage {
  readonly id = input.required<string>();
  protected readonly me = me;
  protected readonly article = signal<PublicArticle | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly label = label;
  protected readonly formatDate = formatDate;
  protected readonly linkShown = linkShown;

  ngOnInit() {
    getArticle(this.id())
      .then((a) => this.article.set(a))
      .catch((e: Error) => this.error.set(e.message));
  }
}

@Component({
  selector: "app-not-found",
  imports: [AppLink, SiteHeader],
  template: `
    <div class="site">
      <app-site-header />
      <main class="wrap">
        <section class="hero"><h1>Page not found</h1><p><a appLink="/">Go to the homepage</a></p></section>
      </main>
    </div>
  `,
})
export class NotFound {}

