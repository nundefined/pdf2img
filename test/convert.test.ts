import { describe, expect, it, vi } from "vitest";

import { convertPdfToImages } from "../src/convert.js";
import { ExitCode, FileWriteError, PartialConversionError, UserInputError } from "../src/errors.js";
import type { CanvasLike, ConvertOptions, PdfDocumentHandle, RenderedPage } from "../src/types.js";

function createCanvasStub(): CanvasLike {
  return {
    width: 100,
    height: 100,
    toBuffer: () => Buffer.from("image")
  };
}

function createDocumentStub(pageCount: number): PdfDocumentHandle {
  return {
    numPages: pageCount,
    getPage: async () => ({})
  };
}

function createRenderedPage(pageNumber: number): RenderedPage {
  return {
    pageNumber,
    width: 100,
    height: 100,
    canvas: createCanvasStub()
  };
}

function baseOptions(): ConvertOptions {
  return {
    inputPath: "/tmp/input.pdf",
    outDir: "/tmp/out",
    format: "png",
    dpi: 150,
    quality: 85,
    pages: undefined,
    prefix: "page",
    concurrency: 2,
    overwrite: false
  };
}

describe("convertPdfToImages", () => {
  it("converts selected pages and returns sorted output", async () => {
    const doc = createDocumentStub(3);
    const openPdfDocument = vi.fn().mockResolvedValue(doc);
    const renderPdfPage = vi.fn(async (_doc: PdfDocumentHandle, page: number) => createRenderedPage(page));
    const writeCanvasImage = vi.fn(async ({ pageNumber }: { pageNumber: number }) => {
      if (pageNumber === 3) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      return `/tmp/out/page-${pageNumber}.png`;
    });
    const closePdfDocument = vi.fn().mockResolvedValue(undefined);
    const now = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(50);

    const result = await convertPdfToImages(
      {
        ...baseOptions(),
        pages: [3, 2]
      },
      {
        openPdfDocument,
        renderPdfPage,
        writeCanvasImage,
        closePdfDocument,
        now
      }
    );

    expect(result.pageCount).toBe(3);
    expect(result.failedPages).toEqual([]);
    expect(result.writtenFiles).toEqual([
      { page: 2, path: "/tmp/out/page-2.png" },
      { page: 3, path: "/tmp/out/page-3.png" }
    ]);
    expect(result.durationMs).toBe(40);
    expect(closePdfDocument).toHaveBeenCalledTimes(1);
  });

  it("returns partial conversion error when a page write fails", async () => {
    const doc = createDocumentStub(2);

    try {
      await convertPdfToImages(baseOptions(), {
        openPdfDocument: vi.fn().mockResolvedValue(doc),
        renderPdfPage: vi.fn(async (_doc: PdfDocumentHandle, page: number) => createRenderedPage(page)),
        writeCanvasImage: vi.fn(async ({ pageNumber }: { pageNumber: number }) => {
          if (pageNumber === 2) {
            throw new FileWriteError("cannot write");
          }
          return `/tmp/out/page-${pageNumber}.png`;
        }),
        closePdfDocument: vi.fn().mockResolvedValue(undefined),
        now: vi.fn().mockReturnValueOnce(0).mockReturnValueOnce(25)
      });

      throw new Error("Expected convertPdfToImages to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(PartialConversionError);
      const typed = error as PartialConversionError;
      expect(typed.exitCode).toBe(ExitCode.FileWriteFailed);
      expect(typed.result.writtenFiles).toHaveLength(1);
      expect(typed.result.failedPages).toEqual([{ page: 2, reason: "cannot write" }]);
    }
  });

  it("throws user input error for out-of-range page", async () => {
    await expect(
      convertPdfToImages(
        {
          ...baseOptions(),
          pages: [5]
        },
        {
          openPdfDocument: vi.fn().mockResolvedValue(createDocumentStub(3)),
          renderPdfPage: vi.fn(),
          writeCanvasImage: vi.fn(),
          closePdfDocument: vi.fn().mockResolvedValue(undefined)
        }
      )
    ).rejects.toBeInstanceOf(UserInputError);
  });
});
