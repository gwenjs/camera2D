import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Camera2DPlugin } from "../src/plugin.js";
import { sourceFiles } from "./support/repo.js";

const ROOT = new URL("..", import.meta.url).pathname;

/** The file text, or "" when the file is absent, so a red test is an assertion, never ENOENT. */
function readText(file: string): string {
  return existsSync(join(ROOT, file)) ? readFileSync(join(ROOT, file), "utf8") : "";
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
});
