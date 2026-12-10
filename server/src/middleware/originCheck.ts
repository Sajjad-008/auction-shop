import type { RequestHandler } from "express";
import { messages, sendError } from "../errors.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const createOriginCheck =
  (allowedOrigin: string): RequestHandler =>
  (req, res, next) => {
    const origin = req.header("origin");
    if (
      !SAFE_METHODS.has(req.method) &&
      origin !== undefined &&
      origin !== allowedOrigin
    ) {
      sendError(res, 403, "ORIGIN_NOT_ALLOWED", messages.originNotAllowed);
      return;
    }
    next();
  };
