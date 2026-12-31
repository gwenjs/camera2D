import { expect, it } from "vitest";
import { readText } from "./support/repo.js";

it.each([
  [
    "docs/api/index.md",
    /### `usePixelPerfect\(viewportId\?\)`[^#]*\*\*Throws\*\* `CameraViewportNotFoundError`/,
  ],
  ["docs/api/errors.md", /`usePixelPerfect\(\)`[^#]*`CAMERA:VIEWPORT_NOT_FOUND`/],
  ["docs/fr/api/errors.md", /`usePixelPerfect\(\)`[^#]*`CAMERA:VIEWPORT_NOT_FOUND`/],
])("A4 %s says that a viewport that does not exist throws", (page, sentence) => {
  expect(readText(page)).toMatch(sentence);
});
