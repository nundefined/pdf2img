import { readFile } from "node:fs/promises";

import { createCanvas } from "@napi-rs/canvas";

import { PdfOpenError, RenderError } from "../errors.js";
import type { CanvasLike, PdfDocumentHandle, RenderedPage } from "../types.js";

interface PdfJsModule {
  getDocument: (
    source: Record<string, unknown>
  ) => {
    promise: Promise<PdfDocumentHandle>;
  };
}

interface PdfPageLike {
  getViewport: (params: { scale: number }) => { width: number; height: number };
  render: (params: {
    canvasContext: unknown;
    viewport: { width: number; height: number };
  }) => { promise: Promise<void> };
  cleanup?: () => void;
}

async function loadPdfJs(): Promise<PdfJsModule> {
  return (await import("pdfjs-dist/legacy/build/pdf.mjs")) as PdfJsModule;
}

function toPdfOpenMessage(error: unknown, inputPath: string): string {
  if (error && typeof error === "object") {
    const maybeError = error as { name?: string; message?: string };
    if (maybeError.name === "PasswordException") {
      return `Failed to open encrypted PDF: ${inputPath}. Check --password.`;
    }
  }

  return `Failed to open PDF: ${inputPath}`;
}

export async function openPdfDocument(
  inputPath: string,
  password?: string
): Promise<PdfDocumentHandle> {
  let data: Uint8Array;

  try {
    const fileBuffer = await readFile(inputPath);
    data = new Uint8Array(fileBuffer.buffer, fileBuffer.byteOffset, fileBuffer.byteLength);
  } catch (error) {
    throw new PdfOpenError(`Failed to read PDF file: ${inputPath}`, error);
  }

  try {
    const pdfjs = await loadPdfJs();
    const loadingTask = pdfjs.getDocument({
      data,
      password,
      disableWorker: true,
      isEvalSupported: false,
      useSystemFonts: true
    });
    return await loadingTask.promise;
  } catch (error) {
    throw new PdfOpenError(toPdfOpenMessage(error, inputPath), error);
  }
}

export async function closePdfDocument(document: PdfDocumentHandle | undefined): Promise<void> {
  if (!document) {
    return;
  }

  try {
    if (typeof document.cleanup === "function") {
      await document.cleanup();
    }
  } catch {
    // Ignore cleanup failures during shutdown.
  }

  try {
    if (typeof document.destroy === "function") {
      await document.destroy();
    }
  } catch {
    // Ignore destroy failures during shutdown.
  }
}

export async function renderPdfPage(
  document: PdfDocumentHandle,
  pageNumber: number,
  dpi: number
): Promise<RenderedPage> {
  let page: PdfPageLike | undefined;

  try {
    page = (await document.getPage(pageNumber)) as PdfPageLike;
    const scale = dpi / 72;
    const viewport = page.getViewport({ scale });

    const width = Math.max(1, Math.ceil(viewport.width));
    const height = Math.max(1, Math.ceil(viewport.height));

    const canvas = createCanvas(width, height) as unknown as CanvasLike & {
      getContext: (kind: "2d") => unknown;
    };
    const context = canvas.getContext("2d");

    const renderTask = page.render({
      canvasContext: context,
      viewport
    });

    await renderTask.promise;

    return {
      pageNumber,
      width,
      height,
      canvas
    };
  } catch (error) {
    throw new RenderError(`Failed to render page ${pageNumber}.`, error);
  } finally {
    if (page && typeof page.cleanup === "function") {
      page.cleanup();
    }
  }
}
