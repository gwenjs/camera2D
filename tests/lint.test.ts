import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readJson, readText, root, section } from "./support/repo.js";

/** What `pnpm lint` gives to oxlint. */
const ARGS = String(section(readJson("package.json"), "scripts").lint)
  .split(" ")
  .slice(1);
const FOLDERS = ["src", "tests", "scripts"];
let work: string;

beforeAll(() => {
  // Out of the repository: other tests read the files of `src` at the same time.
  work = mkdtempSync(path.join(tmpdir(), "camera2d-lint-"));
  for (const folder of FOLDERS) mkdirSync(path.join(work, folder));
});

afterAll(() => rmSync(work, { recursive: true, force: true }));

/** Runs the command of `pnpm lint`, with the rules of this repository, on one file of `folder`. */
function lint(folder: string, code: string) {
  for (const each of FOLDERS) writeFileSync(path.join(work, each, "file.ts"), "export {};\n");
  writeFileSync(path.join(work, folder, "file.ts"), code);
  const args = ARGS.map((arg) => (arg.endsWith(".json") ? path.join(root, arg) : arg));
  const bin = path.join(root, "node_modules/.bin/oxlint");
  const { status, stdout } = spawnSync(bin, args, { cwd: work, encoding: "utf8" });
  return { status, said: stdout };
}

describe("the lint of this repository (#60)", () => {
  it("the CI runs the command of pnpm lint, on src, tests and scripts", () => {
    expect(ARGS).toEqual(["--config", "oxlint.json", ...FOLDERS]);
    const [, inCi] = /npx --yes oxlint@\S+ (.+)/.exec(readText(".github/workflows/ci.yml")) ?? [];
    expect(inCi).toBe(ARGS.join(" "));
  });

  it.each(
    [
      { fault: "an any", rule: "no-explicit-any", code: "export const a: any = 1;\n" },
      {
        fault: "an as",
        rule: "consistent-type-assertions",
        code: "export const a = 1 as number;\n",
      },
      { fault: "a !", rule: "no-non-null-assertion", code: "export const a = [1].at(0)!;\n" },
      { fault: "an unused variable", rule: "no-unused-vars", code: "const a = 1;\nexport {};\n" },
    ].flatMap((each) => ["src", "tests"].map((folder) => ({ ...each, folder }))),
  )("$fault in $folder makes it fail", ({ rule, code, folder }) => {
    const { status, said } = lint(folder, code);

    expect(said).toContain(rule);
    expect(status).toBe(1);
  });

  it("an as const passes", () => {
    expect(lint("src", "export const a = [1] as const;\n").status).toBe(0);
  });
});
