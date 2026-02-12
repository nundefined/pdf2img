import { UserInputError } from "../errors.js";

function parsePositiveInt(value: string, label: string): number {
  if (!/^\d+$/.test(value)) {
    throw new UserInputError(`Invalid ${label}: ${value}`);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new UserInputError(`Invalid ${label}: ${value}`);
  }

  return parsed;
}

export function parsePageRangeSpec(spec: string): number[] {
  const trimmed = spec.trim();
  if (!trimmed) {
    throw new UserInputError("--pages cannot be empty.");
  }

  const pages = new Set<number>();

  for (const rawPart of trimmed.split(",")) {
    const part = rawPart.trim();
    if (!part) {
      throw new UserInputError(`Invalid --pages segment in: ${spec}`);
    }

    if (part.includes("-")) {
      const [startRaw, endRaw, ...rest] = part.split("-").map((v) => v.trim());
      if (!startRaw || !endRaw || rest.length > 0) {
        throw new UserInputError(`Invalid --pages range: ${part}`);
      }

      const start = parsePositiveInt(startRaw, "page range start");
      const end = parsePositiveInt(endRaw, "page range end");
      if (start > end) {
        throw new UserInputError(`Invalid --pages range: ${part} (start > end)`);
      }

      for (let page = start; page <= end; page += 1) {
        pages.add(page);
      }
      continue;
    }

    pages.add(parsePositiveInt(part, "page"));
  }

  return [...pages].sort((a, b) => a - b);
}

export function resolveRequestedPages(requested: number[] | undefined, totalPages: number): number[] {
  if (!Number.isInteger(totalPages) || totalPages <= 0) {
    throw new UserInputError(`PDF reports invalid page count: ${totalPages}`);
  }

  if (!requested || requested.length === 0) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  for (const page of requested) {
    if (page < 1 || page > totalPages) {
      throw new UserInputError(
        `Requested page ${page} is out of range. PDF has ${totalPages} page(s).`
      );
    }
  }

  return [...new Set(requested)].sort((a, b) => a - b);
}
