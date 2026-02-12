import pLimit from "p-limit";

import {
  AppError,
  ExitCode,
  FileWriteError,
  PartialConversionError,
  RenderError,
  UserInputError,
  toErrorMessage
} from "./errors.js";
import {
  type WriteImageOptions,
  writeCanvasImage as defaultWriteCanvasImage
} from "./io/write-image.js";
import {
  closePdfDocument as defaultClosePdfDocument,
  openPdfDocument as defaultOpenPdfDocument,
  renderPdfPage as defaultRenderPdfPage
} from "./pdf/render.js";
import type { ConvertOptions, ConvertResult, PdfDocumentHandle, RenderedPage } from "./types.js";
import { resolveRequestedPages } from "./utils/page-range.js";

export interface ConvertDependencies {
  openPdfDocument: (inputPath: string, password?: string) => Promise<PdfDocumentHandle>;
  renderPdfPage: (
    document: PdfDocumentHandle,
    pageNumber: number,
    dpi: number
  ) => Promise<RenderedPage>;
  closePdfDocument: (document: PdfDocumentHandle | undefined) => Promise<void>;
  writeCanvasImage: (options: WriteImageOptions) => Promise<string>;
  now: () => number;
}

const defaultDependencies: ConvertDependencies = {
  openPdfDocument: defaultOpenPdfDocument,
  renderPdfPage: defaultRenderPdfPage,
  closePdfDocument: defaultClosePdfDocument,
  writeCanvasImage: defaultWriteCanvasImage,
  now: () => Date.now()
};

function validateOptions(options: ConvertOptions): void {
  if (!Number.isFinite(options.dpi) || options.dpi <= 0) {
    throw new UserInputError(`--dpi must be a positive number. Received: ${options.dpi}`);
  }

  if (!Number.isInteger(options.quality) || options.quality < 1 || options.quality > 100) {
    throw new UserInputError(`--quality must be an integer between 1 and 100. Received: ${options.quality}`);
  }

  if (!Number.isInteger(options.concurrency) || options.concurrency <= 0) {
    throw new UserInputError(
      `--concurrency must be a positive integer. Received: ${options.concurrency}`
    );
  }

  if (options.pages) {
    for (const page of options.pages) {
      if (!Number.isInteger(page) || page <= 0) {
        throw new UserInputError(`Invalid page number in --pages: ${page}`);
      }
    }
  }
}

function classifyPageFailure(error: unknown): ExitCode {
  if (error instanceof FileWriteError) {
    return ExitCode.FileWriteFailed;
  }
  if (error instanceof RenderError) {
    return ExitCode.RenderFailed;
  }
  if (error instanceof AppError) {
    return error.exitCode;
  }
  return ExitCode.RenderFailed;
}

function mergeFailureCode(current: ExitCode | undefined, incoming: ExitCode): ExitCode {
  if (!current) {
    return incoming;
  }
  if (current === ExitCode.FileWriteFailed || incoming === ExitCode.FileWriteFailed) {
    return ExitCode.FileWriteFailed;
  }
  if (current === ExitCode.RenderFailed || incoming === ExitCode.RenderFailed) {
    return ExitCode.RenderFailed;
  }
  return incoming;
}

export async function convertPdfToImages(
  options: ConvertOptions,
  dependencies: Partial<ConvertDependencies> = {}
): Promise<ConvertResult> {
  validateOptions(options);

  const deps: ConvertDependencies = {
    ...defaultDependencies,
    ...dependencies
  };

  const startedAt = deps.now();
  let document: PdfDocumentHandle | undefined;

  try {
    document = await deps.openPdfDocument(options.inputPath, options.password);
    const selectedPages = resolveRequestedPages(options.pages, document.numPages);

    if (selectedPages.length === 0) {
      throw new UserInputError("No pages selected for conversion.");
    }

    const writtenFiles: ConvertResult["writtenFiles"] = [];
    const failedPages: ConvertResult["failedPages"] = [];
    let exitCode: ExitCode | undefined;

    const limit = pLimit(options.concurrency);

    await Promise.all(
      selectedPages.map((pageNumber) =>
        limit(async () => {
          try {
            const rendered = await deps.renderPdfPage(document as PdfDocumentHandle, pageNumber, options.dpi);
            const outputPath = await deps.writeCanvasImage({
              canvas: rendered.canvas,
              outDir: options.outDir,
              prefix: options.prefix,
              pageNumber,
              totalPages: document?.numPages ?? selectedPages.length,
              format: options.format,
              quality: options.quality,
              overwrite: options.overwrite
            });

            writtenFiles.push({ page: pageNumber, path: outputPath });
          } catch (error) {
            const pageExitCode = classifyPageFailure(error);
            exitCode = mergeFailureCode(exitCode, pageExitCode);
            failedPages.push({ page: pageNumber, reason: toErrorMessage(error) });
          }
        })
      )
    );

    writtenFiles.sort((a, b) => a.page - b.page);
    failedPages.sort((a, b) => a.page - b.page);

    const result: ConvertResult = {
      pageCount: document.numPages,
      writtenFiles,
      failedPages,
      durationMs: deps.now() - startedAt
    };

    if (failedPages.length > 0) {
      throw new PartialConversionError(
        `${failedPages.length} page(s) failed during conversion.`,
        result,
        exitCode ?? ExitCode.RenderFailed
      );
    }

    return result;
  } finally {
    await deps.closePdfDocument(document);
  }
}
