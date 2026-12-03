import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CameraCorePlugin } from "@gwenjs/camera-core";
import { runPluginConformance } from "@gwenjs/plugin-conformance/runtime";
import { RenderHostPlugin } from "@gwenjs/renderer-core";
import { describe, expect, it } from "vitest";
import { readText, root } from "../support/repo.js";

describe("camera2d base surface (RB1)", () => {
  it("the built ./extension entry exports the version, the plugin name and the hooks", async () => {
    expect(existsSync(path.join(root, "dist/extension.js")), "dist/extension.js exists").toBe(true);
    const entry = await import(pathToFileURL(path.join(root, "dist/extension.js")).href);
    expect(Object.keys(entry).sort()).toEqual([
      "CAMERA2D_EXTENSION_API",
      "CAMERA2D_PLUGIN_NAME",
      "Camera2DHooks",
    ]);
    expect(entry.CAMERA2D_EXTENSION_API).toEqual({ major: 1, minor: 0 });
    expect(Object.isFrozen(entry.CAMERA2D_EXTENSION_API)).toBe(true);
    expect(entry.CAMERA2D_PLUGIN_NAME).toBe("@gwenjs/camera2d");
    expect(Object.keys(entry.Camera2DHooks).sort()).toEqual([
      "camera2d:camera-added",
      "camera2d:camera-removed",
    ]);
  });

  it("RB1 runs for the built package and finds nothing", async () => {
    const report = await runPluginConformance({
      packageName: "@gwenjs/camera2d",
      root,
      factories: [{ export: "Camera2DPlugin" }],
      frameworkProviders: [() => RenderHostPlugin(), () => CameraCorePlugin()],
    });
    expect(report.checks).toContain("base-surface");
    expect(report.findings.map((finding) => `${finding.code} ${finding.message}`)).toEqual([]);
  });

  it("the README names the ./extension entry and every name it exports", () => {
    const readme = readText("README.md");
    for (const name of [
      "./extension",
      "CAMERA2D_EXTENSION_API",
      "CAMERA2D_PLUGIN_NAME",
      "Camera2DHooks",
      "Camera2DExtensionService",
      "Camera2DBehaviour",
      "camera2d:extension",
      "camera2d:camera-added",
      "camera2d:camera-removed",
      "CAMERA2D:BEHAVIOUR_FAILED",
    ]) {
      expect(readme, name).toContain(name);
    }
  });
});
