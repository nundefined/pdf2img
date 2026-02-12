import { access, mkdir, writeFile } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import path from "node:path";

import { FileWriteError } from "../errors.js";
import type { CanvasLike, ImageFormat } from "../types.js";

export interface WriteImageOptions {
  canvas: CanvasLike;
  outDir: string;
  prefix: string;
  pageNumber: number;
  totalPages: number;
  format: ImageFormat;
  quality: number;
  overwrite: boolean;
}

function extensionForFormat(format: ImageFormat): string {
  switch (format) {
    case "png":
      return "png";
    case "jpeg":
      return "jpg";
    case "webp":
      return "webp";
    default:
      return "png";
  }
}

function encodeCanvas(canvas: CanvasLike, format: ImageFormat, quality: number): Buffer {
  const anyCanvas = canvas as unknown as {
    toBuffer: (...args: unknown[]) => Buffer;
  };

  if (format === "png") {
    return anyCanvas.toBuffer("image/png");
  }

  const normalizedQuality = Math.max(0, Math.min(1, quality / 100));
  const mime = format === "jpeg" ? "image/jpeg" : "image/webp";

  try {
    return anyCanvas.toBuffer(mime, { quality: normalizedQuality });
  } catch {
    return anyCanvas.toBuffer(mime, normalizedQuality);
  }
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function buildOutputFileName(
  prefix: string,
  pageNumber: number,
  totalPages: number,
  format: ImageFormat
): string {
  const padLength = Math.max(3, String(totalPages).length);
  const ext = extensionForFormat(format);
  return `${prefix}-${String(pageNumber).padStart(padLength, "0")}.${ext}`;
}

export async function writeCanvasImage(options: WriteImageOptions): Promise<string> {
  const outputDir = path.resolve(options.outDir);

  try {
    await mkdir(outputDir, { recursive: true });
  } catch (error) {
    throw new FileWriteError(`Failed to create output directory: ${outputDir}`, error);
  }

  const fileName = buildOutputFileName(
    options.prefix,
    options.pageNumber,
    options.totalPages,
    options.format
  );
  const outputPath = path.join(outputDir, fileName);

  if (!options.overwrite && (await pathExists(outputPath))) {
    throw new FileWriteError(`Output file already exists: ${outputPath}`);
  }

  let image: Buffer;
  try {
    image = encodeCanvas(options.canvas, options.format, options.quality);
  } catch (error) {
    throw new FileWriteError(`Failed to encode image for page ${options.pageNumber}.`, error);
  }

  try {
    await writeFile(outputPath, image);
  } catch (error) {
    throw new FileWriteError(`Failed to write image file: ${outputPath}`, error);
  }

  return outputPath;
}
