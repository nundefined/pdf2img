import { describe, expect, it } from "vitest";

import { UserInputError } from "../src/errors.js";
import { parsePageRangeSpec, resolveRequestedPages } from "../src/utils/page-range.js";

describe("parsePageRangeSpec", () => {
  it("parses singles and ranges", () => {
    expect(parsePageRangeSpec("1-3,5,8")).toEqual([1, 2, 3, 5, 8]);
  });

  it("deduplicates and sorts", () => {
    expect(parsePageRangeSpec(" 3, 1-2,2,1 ")).toEqual([1, 2, 3]);
  });

  it("throws for invalid values", () => {
    expect(() => parsePageRangeSpec("0")).toThrow(UserInputError);
    expect(() => parsePageRangeSpec("3-2")).toThrow(UserInputError);
    expect(() => parsePageRangeSpec("a")).toThrow(UserInputError);
  });
});

describe("resolveRequestedPages", () => {
  it("returns all pages when request is omitted", () => {
    expect(resolveRequestedPages(undefined, 3)).toEqual([1, 2, 3]);
  });

  it("throws when request exceeds page count", () => {
    expect(() => resolveRequestedPages([4], 3)).toThrow(UserInputError);
  });
});
