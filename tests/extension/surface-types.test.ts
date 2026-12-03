import path from "node:path";
import ts from "@typescript/typescript6";
import { describe, expect, it } from "vitest";
import { isRecord, readJson, root } from "../support/repo.js";

const PROBE = path.join(root, "probe-extension.ts");

/** The d.ts that `package.json` `exports[subpath].types` points to. */
function typesOf(subpath: "." | "./extension"): string {
  const entry = readJson("package.json").exports;
  const found = isRecord(entry) ? entry[subpath] : undefined;
  const types = isRecord(found) ? found.types : undefined;
  expect(types, `exports ${subpath} types`).toBe(
    subpath === "." ? "./dist/index.d.ts" : "./dist/extension.d.ts",
  );
  return path.join(root, String(types));
}

/** Diagnostics of `source`, with `@gwenjs/camera2d` (the root or `/extension`) resolved through `exports` only. */
function diagnosticsOf(source: string, entry: "." | "./extension" = "./extension"): string[] {
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    lib: ["lib.es2022.d.ts"],
    types: [],
    skipLibCheck: false,
    paths: { [`@gwenjs/camera2d${entry.slice(1)}`]: [typesOf(entry)] },
  };
  const host = ts.createCompilerHost(options);
  const original = host.getSourceFile.bind(host);
  host.getSourceFile = (name, languageVersion, ...rest) =>
    name === PROBE
      ? ts.createSourceFile(name, source, languageVersion)
      : original(name, languageVersion, ...rest);
  const exists = host.fileExists.bind(host);
  host.fileExists = (name) => name === PROBE || exists(name);
  const program = ts.createProgram([PROBE], options, host);
  // Only this package's own files: a library check of a dependency is not ours to judge.
  return ts
    .getPreEmitDiagnostics(program)
    .filter((item) => item.file === undefined || !item.file.fileName.includes("/node_modules/"))
    .map((item) => ts.flattenDiagnosticMessageText(item.messageText, "\n"));
}

describe("dist/extension.d.ts alone", () => {
  it("GwenPluginRegistry types the name @gwenjs/camera2d", () => {
    const source = `
      import type { GwenExtensionRequirement } from "@gwenjs/schema";
      import type {} from "@gwenjs/camera2d/extension";
      export const requirement: GwenExtensionRequirement = {
        name: "@gwenjs/camera2d",
        extensionApi: { major: 1, minor: 0 },
      };
    `;
    expect(diagnosticsOf(source)).toEqual([]);
  });

  it("types the service key, the behaviour and the two hooks for an extension author", () => {
    const source = `
      import type { GwenProvides, GwenRuntimeHooks } from "@gwenjs/schema";
      import type { Camera2DBehaviour, Camera2DExtensionService, Camera2DHandle } from "@gwenjs/camera2d/extension";
      export const service: GwenProvides["camera2d:extension"] = {} as Camera2DExtensionService;
      export const count: number = service.behaviours.size + service.registrations;
      export const handle: Camera2DHandle | undefined = service.handle(service.cameras()[0]!);
      export const behaviour: Camera2DBehaviour = { name: "n", update: (_id, h, dt) => h.setZoom(dt) };
      export const added: Parameters<GwenRuntimeHooks["camera2d:camera-added"]>[0] = service.cameras()[0]!;
      export const removed: Parameters<GwenRuntimeHooks["camera2d:camera-removed"]>[0] = service.cameras()[0]!;
    `;
    expect(diagnosticsOf(source)).toEqual([]);
  });

  it("rejects an extension requirement for another major API", () => {
    const source = `
      import type { GwenExtensionRequirement } from "@gwenjs/schema";
      import type {} from "@gwenjs/camera2d/extension";
      export const requirement: GwenExtensionRequirement = {
        name: "@gwenjs/camera2d",
        extensionApi: { major: 2, minor: 0 },
      };
    `;
    const [first] = diagnosticsOf(source);
    expect(first).toContain("not assignable");
  });

  it("the root entry alone, with the library check on, sees the provided key of the plugin", () => {
    const source = `
      import type { Camera2DPlugin } from "@gwenjs/camera2d";
      import type { GwenPluginProvidedKeys } from "@gwenjs/kit/plugin";
      export const key: GwenPluginProvidedKeys<typeof Camera2DPlugin> = "camera2d:extension";
    `;
    expect(diagnosticsOf(source, ".")).toEqual([]);
  });
});
