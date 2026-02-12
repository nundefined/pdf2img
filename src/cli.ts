import path from "node:path";

import { Command, CommanderError, InvalidArgumentError } from "commander";

import { convertPdfToImages } from "./convert.js";
import {
  AppError,
  ExitCode,
  PartialConversionError,
  RenderError,
  UserInputError,
  toErrorMessage
} from "./errors.js";
import type { ConvertOptions, ImageFormat } from "./types.js";
import { parsePageRangeSpec } from "./utils/page-range.js";

interface CliOptions {
  outDir?: string;
  format: ImageFormat;
  dpi: number;
  quality: number;
  pages?: string;
  prefix: string;
  concurrency: number;
  password?: string;
  overwrite: boolean;
  json: boolean;
}

function parsePositiveInteger(raw: string): number {
  if (!/^\d+$/.test(raw)) {
    throw new InvalidArgumentError(`Expected a positive integer, got: ${raw}`);
  }

  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new InvalidArgumentError(`Expected a positive integer, got: ${raw}`);
  }

  return parsed;
}

function parseQuality(raw: string): number {
  const quality = parsePositiveInteger(raw);
  if (quality < 1 || quality > 100) {
    throw new InvalidArgumentError(`Expected quality between 1 and 100, got: ${raw}`);
  }
  return quality;
}

function parseImageFormat(raw: string): ImageFormat {
  const normalized = raw.trim().toLowerCase();
  if (normalized === "png" || normalized === "jpeg" || normalized === "webp") {
    return normalized;
  }
  throw new InvalidArgumentError(`Expected one of: png, jpeg, webp. Got: ${raw}`);
}

export function createProgram(): Command {
  const program = new Command();

  program
    .name("pdf2img")
    .description("Convert each page in a PDF file into an image")
    .argument("<input.pdf>", "Path to input PDF file")
    .option("--out-dir <path>", "Output directory (default: ./<input-name>)")
    .option("--format <png|jpeg|webp>", "Image format", parseImageFormat, "png")
    .option("--dpi <number>", "Render DPI (default: 150)", parsePositiveInteger, 150)
    .option(
      "--quality <number>",
      "Image quality for jpeg/webp in range 1-100 (default: 85)",
      parseQuality,
      85
    )
    .option("--pages <spec>", 'Page selection (example: "1-3,5,8")')
    .option("--prefix <name>", "Output file prefix (default: page)", "page")
    .option("--concurrency <number>", "Parallel page processing (default: 2)", parsePositiveInteger, 2)
    .option("--password <string>", "Password for encrypted PDF")
    .option("--overwrite", "Overwrite existing output files", false)
    .option("--json", "Emit machine-readable JSON output", false)
    .showHelpAfterError();

  return program;
}

function resolveConvertOptions(inputPath: string, cliOptions: CliOptions): ConvertOptions {
  const absoluteInputPath = path.resolve(inputPath);
  const outDir = cliOptions.outDir
    ? path.resolve(cliOptions.outDir)
    : path.resolve(process.cwd(), path.parse(absoluteInputPath).name);

  const prefix = cliOptions.prefix.trim();
  if (!prefix) {
    throw new UserInputError("--prefix cannot be empty.");
  }

  return {
    inputPath: absoluteInputPath,
    outDir,
    format: cliOptions.format,
    dpi: cliOptions.dpi,
    quality: cliOptions.quality,
    pages: cliOptions.pages ? parsePageRangeSpec(cliOptions.pages) : undefined,
    prefix,
    concurrency: cliOptions.concurrency,
    password: cliOptions.password,
    overwrite: cliOptions.overwrite
  };
}

function printSuccess(result: Awaited<ReturnType<typeof convertPdfToImages>>, json: boolean): void {
  if (json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  process.stdout.write(
    `Converted ${result.writtenFiles.length} page(s) from ${result.pageCount} total page(s).\n`
  );

  for (const item of result.writtenFiles) {
    process.stdout.write(`  [page ${item.page}] ${item.path}\n`);
  }
}

function printError(error: unknown, json: boolean): ExitCode {
  if (error instanceof CommanderError) {
    if (error.code === "commander.helpDisplayed") {
      return ExitCode.Success;
    }

    const message = error.message || "Invalid command line input.";
    if (json) {
      process.stderr.write(`${JSON.stringify({ error: message, exitCode: ExitCode.UserInput }, null, 2)}\n`);
    } else {
      process.stderr.write(`${message}\n`);
    }
    return ExitCode.UserInput;
  }

  if (error instanceof AppError) {
    const payload: Record<string, unknown> = {
      error: error.message,
      exitCode: error.exitCode
    };

    if (error instanceof PartialConversionError) {
      payload.result = error.result;
    }

    if (json) {
      process.stderr.write(`${JSON.stringify(payload, null, 2)}\n`);
    } else {
      process.stderr.write(`${error.message}\n`);
      if (error instanceof PartialConversionError) {
        for (const failed of error.result.failedPages) {
          process.stderr.write(`  [page ${failed.page}] ${failed.reason}\n`);
        }
      }
      if (error.exitCode === ExitCode.RenderFailed || error instanceof RenderError) {
        process.stderr.write(
          "Hint: If rendering fails for specific PDFs, try a Poppler backend (pdftocairo/pdftoppm).\n"
        );
      }
    }

    return error.exitCode;
  }

  const unknownMessage = toErrorMessage(error);
  if (json) {
    process.stderr.write(
      `${JSON.stringify({ error: unknownMessage, exitCode: ExitCode.Unknown }, null, 2)}\n`
    );
  } else {
    process.stderr.write(`${unknownMessage}\n`);
  }
  return ExitCode.Unknown;
}

export async function run(argv: string[] = process.argv): Promise<number> {
  const program = createProgram();
  program.exitOverride();

  let cliOptions: CliOptions;
  let inputPath: string;

  try {
    await program.parseAsync(argv);
    cliOptions = program.opts<CliOptions>();

    const [rawInput] = program.args;
    if (typeof rawInput !== "string") {
      throw new UserInputError("Input PDF path is required.");
    }

    inputPath = rawInput;
  } catch (error) {
    return printError(error, false);
  }

  try {
    const options = resolveConvertOptions(inputPath, cliOptions);
    const result = await convertPdfToImages(options);
    printSuccess(result, cliOptions.json);
    return ExitCode.Success;
  } catch (error) {
    return printError(error, cliOptions.json);
  }
}
