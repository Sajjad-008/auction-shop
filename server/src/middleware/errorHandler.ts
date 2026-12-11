import type { ErrorRequestHandler } from "express";
import { AppError, messages, sendError } from "../errors.js";
import type { Logger } from "../logger.js";

const hasType = (error: unknown, type: string): boolean =>
  typeof error === "object" &&
  error !== null &&
  "type" in error &&
  (error as { type: unknown }).type === type;

export const createErrorHandler =
  (logger: Logger): ErrorRequestHandler =>
  (error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    if (error instanceof AppError) {
      sendError(
        res,
        error.status,
        error.code,
        error.message,
        error.fields,
        error.details,
      );
      return;
    }
    if (hasType(error, "entity.parse.failed")) {
      sendError(res, 400, "INVALID_JSON", messages.invalidJson);
      return;
    }
    if (hasType(error, "entity.too.large")) {
      sendError(res, 413, "PAYLOAD_TOO_LARGE", messages.payloadTooLarge);
      return;
    }

    // جزئیات فقط در لاگ می‌ماند، نه در پاسخ
    logger.error("unhandled_error", {
      requestId: res.locals.requestId,
      message: error instanceof Error ? error.message : "unknown",
      stack: error instanceof Error ? error.stack : undefined,
    });
    sendError(res, 500, "INTERNAL_ERROR", messages.internal);
  };
