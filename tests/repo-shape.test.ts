import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "@typescript/typescript6";
import { describe, expect, it } from "vitest";
import { Camera2DPlugin } from "../src/plugin.js";
import { sourceFiles } from "./support/repo.js";

const ROOT = new URL("..", import.meta.url).pathname;

/** The file text, or "" when the file is absent, so a red test is an assertion, never ENOENT. */
function readText(file: string): string {
  return existsSync(join(ROOT, file)) ? readFileSync(join(ROOT, file), "utf8") : "";
}

/** The types `text` takes from a `#gwen/*` entry. A type imported without the `type` keyword is not seen. */
function engineTypeImports(file: string, text: string): string[] {
  const found: string[] = [];
  const add = (name: string, from: ts.Node | undefined): void => {
    if (from === undefined || !ts.isStringLiteralLike(from)) return;
    if (from.text.startsWith("#gwen/")) found.push(`${file}: ${name} from ${from.text}`);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const names = clause?.namedBindings;
      if (clause?.isTypeOnly) add(clause.getText(), node.moduleSpecifier);
      else if (names !== undefined && ts.isNamedImports(names)) {
        for (const name of names.elements)
          if (name.isTypeOnly) add(name.getText(), node.moduleSpecifier);
      }
    } else if (ts.isExportDeclaration(node)) {
      const names = node.exportClause;
      if (node.isTypeOnly) add(node.getText(), node.moduleSpecifier);
      else if (names !== undefined && ts.isNamedExports(names)) {
        for (const name of names.elements)
          if (name.isTypeOnly) add(name.getText(), node.moduleSpecifier);
      }
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(node.getText(), node.argument.literal);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true));
  return found;
}

describe("repository shape", () => {
  it("declares the gwen manifest of the plugin it exports", () => {
    const plugin = Camera2DPlugin();

    expect(JSON.parse(readText("package.json"))).toMatchObject({
      gwen: {
        type: "plugin",
        hookNamespace: "camera2d",
        provides: ["camera2d:extension"],
        requires: plugin.requires,
      },
    });
  });

  it("exports ./extension from dist", () => {
    const manifest = JSON.parse(readText("package.json")) as {
      exports?: Record<string, unknown>;
    };

    expect(manifest.exports?.["./extension"]).toEqual({
      types: "./dist/extension.d.ts",
      import: "./dist/extension.js",
    });
  });

  it("runs the conformance workflow pinned by a full sha and keeps no custom stack job", () => {
    const ci = readText(".github/workflows/ci.yml");

    expect(ci).toMatch(
      /uses: gwenjs\/gwen\/\.github\/workflows\/plugin-conformance\.yml@[0-9a-f]{40}\b/,
    );
    expect(ci).not.toMatch(/stack-tarballs|registry\.mjs/);
    expect(ci).not.toContain("gh run list");
  });

  it("pins @gwenjs/core and @gwenjs/vite as exact dev dependencies and has no imports field", () => {
    const manifest = JSON.parse(readText("package.json")) as Record<string, unknown>;
    const dev = (manifest.devDependencies ?? {}) as Record<string, string>;

    expect(dev["@gwenjs/core"]).toMatch(/^\d+\.\d+\.\d+-integration\.\d+\.g[0-9a-f]+$/);
    expect(dev["@gwenjs/vite"]).toBe(dev["@gwenjs/core"]);
    expect(manifest).not.toHaveProperty("imports");
  });

  it("src and tests import the core only through #gwen entries, the schema, core/testing and core/node", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(["src", "tests", "examples"])) {
      for (const match of readText(file).matchAll(
        /^(?:import|export)\b[^;'"]*?\bfrom\s+["'](@gwenjs\/core(?:\/[^"']*)?)["']/gm,
      )) {
        const specifier = match[1];
        const testOnly = specifier === "@gwenjs/core/testing" || specifier === "@gwenjs/core/node";
        if (testOnly && file.startsWith("tests/")) continue;
        offenders.push(`${file}: ${specifier}`);
      }
    }

    expect(offenders).toEqual([]);
  });

  it("src takes no type from a #gwen entry: the engine type is GwenPluginEngine of @gwenjs/schema", () => {
    const files = sourceFiles(["src"]);
    expect(files.length, "src files").toBeGreaterThan(0);

    expect(files.flatMap((file) => engineTypeImports(file, readText(file)))).toEqual([]);
  });

  it("the library build and the tests resolve the #gwen entries with engineEntryAliases, and the tests inline renderer-core, camera-core and plugin-conformance", () => {
    for (const file of ["vite.config.ts", "vitest.config.ts"]) {
      const config = readText(file);

      expect(config, file).toMatch(/import \{ engineEntryAliases \} from ["']@gwenjs\/vite["']/);
      expect(config, file).toMatch(/alias:\s*engineEntryAliases\(\)/);
    }
    // renderer-core and camera-core keep #gwen ids in their built files: Vite must load them.
    // plugin-conformance imports the built entry: inlined, that import goes through Vite too,
    // so the entry and the tests share one camera-core.
    expect(readText("vitest.config.ts")).toMatch(
      /inline:\s*\[["']@gwenjs\/renderer-core["'],\s*["']@gwenjs\/camera-core["'],\s*["']@gwenjs\/plugin-conformance["']\]/,
    );
  });

  it("every tsconfig takes the editor types of the #gwen entries from @gwenjs/vite/virtual", () => {
    for (const file of ["tsconfig.json", "tsconfig.test.json"]) {
      const text = readText(file);
      const config = (text ? JSON.parse(text) : {}) as { compilerOptions?: { types?: unknown } };
      const types = config.compilerOptions?.types;

      expect(Array.isArray(types) ? types : [], file).toContain("@gwenjs/vite/virtual");
    }
  });

  // The next ones read the text of the workflows. They do not prove a GitHub run.
  it("only main puts the site online, and a pull request still builds it", () => {
    const docs = readText(".github/workflows/deploy-docs.yml");
    expect(docs).toMatch(/^ {2}pull_request:$/m);
    expect(docs).toMatch(/^ {2}deploy:\n {4}if: github\.ref == 'refs\/heads\/main'$/m);
    const build = docs.slice(docs.indexOf("  build:\n"), docs.indexOf("  deploy:\n"));
    expect(build).toContain("run: pnpm docs:build");
    expect(build).not.toMatch(/^ {4}if:/m);
  });

  it("only a push on main of this repository starts a release", () => {
    const release = readText(".github/workflows/release.yml").replace(/\s+/g, " ");
    expect(release).toContain("on: workflow_run:");
    expect(release).toContain("branches: [main]");
    // `branches` reads the name of the head: a branch of a fork can be named main too.
    expect(release).toContain(
      "release-please: name: Release Please runs-on: ubuntu-latest if: >- " +
        "github.event.workflow_run.conclusion == 'success' && " +
        "github.event.workflow_run.event == 'push' && " +
        "github.event.workflow_run.head_repository.full_name == github.repository permissions:",
    );
    // A skipped release job skips the job that needs it.
    expect(release).toContain(
      "publish: name: Publish to npm runs-on: ubuntu-latest needs: [release-please] if: needs.release-please.outputs.releases_created == 'true' permissions:",
    );
  });
});
