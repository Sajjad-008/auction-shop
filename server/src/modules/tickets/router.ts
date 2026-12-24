import express, { Router } from "express";
import { AppError, messages } from "../../errors.js";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import {
  createTicketSchema,
  parseWith,
  replySchema,
  statusFilterSchema,
  statusSchema,
} from "./schemas.js";
import type { TicketsService } from "./service.js";

interface Deps {
  service: TicketsService;
  auth: Auth;
}

const parseNumber = (
  value: string | string[],
  code: string,
  message: string,
): number => {
  if (Array.isArray(value)) throw new AppError(404, code, message);
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1)
    throw new AppError(404, code, message);
  return parsed;
};

const ticketId = (value: string | string[]) =>
  parseNumber(value, "TICKET_NOT_FOUND", messages.ticketNotFound);
const messageId = (value: string | string[]) =>
  parseNumber(value, "MESSAGE_NOT_FOUND", messages.messageNotFound);

export const createTicketsRouter = ({ service, auth }: Deps) => {
  const router = Router();

  const creator = auth.requirePermission("tickets.create");
  const lister = auth.requirePermission("tickets.view_own");
  const participants = auth.requirePermission(
    "tickets.view_own",
    "tickets.answer",
  );
  const desk = auth.requirePermission("tickets.answer");

  router.post("/tickets", creator, async (req, res) => {
    const input = parseWith(createTicketSchema, req.body);
    res.status(201).json(await service.create(getUser(res)!, input));
  });

  router.get("/tickets", lister, async (_req, res) => {
    res.json({ items: await service.listMine(getUser(res)!) });
  });

  router.get("/support/tickets", desk, async (req, res) => {
    const { status } = parseWith(statusFilterSchema, req.query);
    res.json({ items: await service.listAll(status) });
  });

  router.get("/tickets/:id", participants, async (req, res) => {
    res.json({
      ticket: await service.getDetail(ticketId(req.params.id), getUser(res)!),
    });
  });

  router.post("/tickets/:id/messages", participants, async (req, res) => {
    const { text } = parseWith(replySchema, req.body);
    res
      .status(201)
      .json(await service.reply(ticketId(req.params.id), getUser(res)!, text));
  });

  router.post("/tickets/:id/status", participants, async (req, res) => {
    const { status } = parseWith(statusSchema, req.body);
    res.json({
      ticket: await service.changeStatus(
        ticketId(req.params.id),
        getUser(res)!,
        status,
      ),
    });
  });

  router.put(
    "/tickets/:id/messages/:mid/images",
    participants,
    express.raw({
      type: ["image/jpeg", "image/png", "image/webp"],
      limit: "300kb",
    }),
    async (req, res) => {
      const data: unknown = req.body;
      if (!Buffer.isBuffer(data))
        throw new AppError(415, "INVALID_IMAGE", messages.invalidImage);
      await service.addImage(
        ticketId(req.params.id),
        messageId(req.params.mid),
        getUser(res)!,
        data,
      );
      res.status(204).end();
    },
  );

  router.get(
    "/tickets/:id/messages/:mid/images/:n",
    participants,
    async (req, res) => {
      const position = parseNumber(
        req.params.n,
        "MESSAGE_NOT_FOUND",
        messages.messageNotFound,
      );
      const image = await service.getImage(
        ticketId(req.params.id),
        messageId(req.params.mid),
        position,
        getUser(res)!,
      );
      res.type(image.contentType);
      res.set("Cross-Origin-Resource-Policy", "cross-origin");
      res.set("Cache-Control", "private, no-store");
      res.send(image.data);
    },
  );

  return router;
};
