import { describe, expect, it } from "vitest";
import { readText } from "./support/repo.js";

const FOLLOW_CODES = [
  "CAMERA:FOLLOW_TARGET_DEAD",
  "CAMERA:FOLLOW_TARGET_NO_TRANSFORM",
  "CAMERA:FOLLOW_TARGET_DORMANT",
  "CAMERA:INVALID_FOLLOW_OPTIONS",
];

const DORMANT_TAG = "@throws {CameraFollowTargetDormantError}";

/** The JSDoc of `Camera2DHandle.follow`, from its first line to the `follow(` declaration. */
function followJsDoc(types: string): string {
  const start = types.indexOf("* Follow the 2D transform");
  expect(
    start,
    "the follow JSDoc starts with `* Follow the 2D transform` in src/types.ts",
  ).toBeGreaterThanOrEqual(0);
  const end = types.indexOf("follow(", start);
  expect(end, "the follow JSDoc is followed by `follow(` in src/types.ts").toBeGreaterThan(start);
  return types.slice(start, end);
}

/** The first match of the errors-table row of `code` for `follow`, or an empty string when it has none. */
function followRow(api: string, code: string): string {
  const match = new RegExp(`^\\| \`${code}\` \\| \`follow\` \\|.*$`, "m").exec(api);
  expect(match, `${code} has a follow row in docs/api/index.md`).not.toBeNull();
  return match?.[0] ?? "";
}

describe("the follow errors are listed where a game developer reads them", () => {
  it("the @throws tags of Camera2DHandle.follow name every follow error and its class", () => {
    const jsDoc = followJsDoc(readText("src/types.ts"));
    for (const code of FOLLOW_CODES) {
      expect(jsDoc.includes(`\`${code}\``), `${code} in backticks in the follow JSDoc`).toBe(true);
    }
    const tagStart = jsDoc.indexOf(DORMANT_TAG);
    expect(tagStart, `${DORMANT_TAG} in the follow JSDoc`).toBeGreaterThanOrEqual(0);
    const nextTag = jsDoc.indexOf("@throws", tagStart + 1);
    const dormantTag = jsDoc.slice(tagStart, nextTag === -1 ? jsDoc.length : nextTag);
    expect(
      dormantTag.includes("gets `CAMERA:FOLLOW_TARGET_NO_TRANSFORM` first"),
      "the DORMANT @throws tag says a released target with no 2D transform gets `CAMERA:FOLLOW_TARGET_NO_TRANSFORM` first",
    ).toBe(true);
  });

  it("the errors table of docs/api/index.md has one follow row per error", () => {
    const api = readText("docs/api/index.md");
    const rows = new Map(FOLLOW_CODES.map((code) => [code, followRow(api, code)]));
    const dormantRow = rows.get("CAMERA:FOLLOW_TARGET_DORMANT") ?? "";
    expect(
      dormantRow.includes("`CAMERA:FOLLOW_TARGET_NO_TRANSFORM`"),
      "the DORMANT row names `CAMERA:FOLLOW_TARGET_NO_TRANSFORM` (a released target with no 2D transform gets it first)",
    ).toBe(true);
    expect(
      dormantRow.includes("`camera:follow-lost`"),
      "the DORMANT row names `camera:follow-lost` (the event fired the frame after a follow asked in the frame of the release)",
    ).toBe(true);
  });

  it("the README names every follow error", () => {
    const readme = readText("README.md");
    for (const code of FOLLOW_CODES) {
      expect(readme.includes(`\`${code}\``), `${code} in backticks in README.md`).toBe(true);
    }
  });
});
