import { Directive, input } from "@angular/core";
import { followLink } from "../lib/app.js";

/** <a appLink="/path"> navigates inside the app (and still opens in a new tab with Ctrl/Cmd-click). */
@Directive({
  selector: "a[appLink]",
  host: { "[attr.href]": "appLink()", "(click)": "go($event)" },
})
export class AppLink {
  readonly appLink = input.required<string>();
  go(event: MouseEvent) {
    followLink(event, this.appLink());
  }
}
