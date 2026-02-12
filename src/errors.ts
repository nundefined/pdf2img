import type { ConvertResult } from "./types.js";

export enum ExitCode {
  Success = 0,
  Unknown = 1,
  UserInput = 2,
  PdfOpenFailed = 3,
  RenderFailed = 4,
  FileWriteFailed = 5
}

export class AppError extends Error {
  readonly exitCode: ExitCode;

  constructor(message: string, exitCode: ExitCode, cause?: unknown) {
    super(message);
    this.name = this.constructor.name;
    this.exitCode = exitCode;
    if (cause !== undefined) {
      Object.defineProperty(this, "cause", {
        enumerable: false,
        configurable: true,
        writable: false,
        value: cause
      });
    }
  }
}

export class UserInputError extends AppError {
  constructor(message: string, cause?: unknown) {
    super(message, ExitCode.UserInput, cause);
  }
}

export class PdfOpenError extends AppError {
  constructor(message: string, cause?: unknown) {
    super(message, ExitCode.PdfOpenFailed, cause);
  }
}

export class RenderError extends AppError {
  constructor(message: string, cause?: unknown) {
    super(message, ExitCode.RenderFailed, cause);
  }
}

export class FileWriteError extends AppError {
  constructor(message: string, cause?: unknown) {
    super(message, ExitCode.FileWriteFailed, cause);
  }
}

export class PartialConversionError extends AppError {
  readonly result: ConvertResult;

  constructor(message: string, result: ConvertResult, exitCode: ExitCode) {
    super(message, exitCode);
    this.result = result;
  }
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}
