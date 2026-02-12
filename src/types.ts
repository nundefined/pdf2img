export type ImageFormat = "png" | "jpeg" | "webp";

export interface ConvertOptions {
  inputPath: string;
  outDir: string;
  format: ImageFormat;
  dpi: number;
  quality: number;
  pages?: number[];
  prefix: string;
  concurrency: number;
  password?: string;
  overwrite: boolean;
}

export interface WrittenFile {
  page: number;
  path: string;
}

export interface FailedPage {
  page: number;
  reason: string;
}

export interface ConvertResult {
  pageCount: number;
  writtenFiles: WrittenFile[];
  failedPages: FailedPage[];
  durationMs: number;
}

export interface CanvasLike {
  width: number;
  height: number;
  toBuffer: (...args: unknown[]) => Buffer;
}

export interface PdfDocumentHandle {
  numPages: number;
  getPage: (pageNumber: number) => Promise<unknown>;
  cleanup?: () => Promise<void> | void;
  destroy?: () => Promise<void> | void;
}

export interface RenderedPage {
  pageNumber: number;
  width: number;
  height: number;
  canvas: CanvasLike;
}
