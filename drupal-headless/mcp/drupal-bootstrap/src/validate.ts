import { z } from "zod";

export const projectDir = z
  .string()
  .optional()
  .describe("Absolute path of the Drupal project (the folder with composer.json). Defaults to DRUPAL_PROJECT_DIR or the current folder.");

export const confirm = z
  .boolean()
  .optional()
  .describe("Must be true to apply. Without it the tool only reports what would change.");

export const machineName = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/, "Drupal machine name: lowercase letters, digits, underscores");

export const drupalPackage = z
  .string()
  .regex(/^drupal\/[a-z][a-z0-9_]{0,63}$/, "Only drupal.org projects are allowed, e.g. drupal/pathauto");

export const versionConstraint = z
  .string()
  .regex(/^[\^~]?[0-9][0-9A-Za-z.*\-]*(\s*\|\|\s*[\^~]?[0-9][0-9A-Za-z.*\-]*)*$/, "Composer constraint like ^2.1 or ~1.0")
  .optional();

export const origin = z
  .string()
  .regex(/^https?:\/\/[A-Za-z0-9.\-]+(:\d{1,5})?$/, "Origin without path, e.g. http://localhost:3000");

export const ddevName = z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/, "lowercase letters, digits and dashes");

/** A drush argument or option. Spawned without a shell, but kept plain anyway. */
export const drushArg = z.string().regex(/^[A-Za-z0-9_.:\/=@,+\-]+$/, "plain drush argument");
