import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Camera2DPlugin } from "../src/plugin.js";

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
});
