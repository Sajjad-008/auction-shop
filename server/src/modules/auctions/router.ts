import express, { Router } from "express";
import { AppError, messages } from "../../errors.js";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import {
  createAuctionSchema,
  decisionSchema,
  listQuerySchema,
  parseWith,
  removeSchema,
} from "./schemas.js";
import type { AuctionsService } from "./service.js";

interface Deps {
  service: AuctionsService;
  auth: Auth;
}

const parseId = (value: string | string[]): number => {
  if (Array.isArray(value)) {
    throw new AppError(404, "AUCTION_NOT_FOUND", messages.auctionNotFound);
  }

  const id = Number(value);

  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(404, "AUCTION_NOT_FOUND", messages.auctionNotFound);
  }

  return id;
};

export const createCategoriesRouter = ({ service }: Deps) => {
  const router = Router();

  router.get("/", async (_req, res) => {
    const categoriesService = service as AuctionsService & {
      listCategories: () => Promise<unknown[]>;
    };

    res.json({ categories: await categoriesService.listCategories() });
  });

  return router;
};

export const createAuctionsRouter = ({ service, auth }: Deps) => {
  const router = Router();

  // ثبت مزایده جدید
  router.post(
    "/",
    auth.requirePermission("auctions.create"),
    async (req, res) => {
      const input = parseWith(createAuctionSchema, req.body);

      const auction = await service.create(getUser(res)!, input);

      res.status(201).json({ auction });
    },
  );

  // فهرست مزایده‌های عمومی
  router.get("/", async (req, res) => {
    res.json(await service.listPublic(parseWith(listQuerySchema, req.query)));
  });

  // ویرایش مزایده ردشده توسط فروشنده
  router.put(
    "/:id",
    auth.requirePermission("auctions.update_own"),
    async (req, res) => {
      const input = parseWith(createAuctionSchema, req.body);

      res.json({
        auction: await service.update(
          parseId(req.params.id),
          getUser(res)!,
          input,
        ),
      });
    },
  );

  // جزئیات مزایده
  router.get("/:id", auth.optionalAuth, async (req, res) => {
    res.json({
      auction: await service.getDetail(parseId(req.params.id), getUser(res)),
    });
  });

  const parsePosition = (value: string | string[]): number => {
    if (Array.isArray(value)) {
      throw new AppError(404, "IMAGE_NOT_FOUND", messages.imageNotFound);
    }

    const position = Number(value);

    if (!Number.isInteger(position) || position < 1) {
      throw new AppError(404, "IMAGE_NOT_FOUND", messages.imageNotFound);
    }

    return position;
  };

  // دریافت تصویر مزایده
  router.get("/:id/images/:n", auth.optionalAuth, async (req, res) => {
    const image = await service.getImage(
      parseId(req.params.id),
      parsePosition(req.params.n),
      getUser(res),
    );

    res.type(image.contentType);

    res.set("Cross-Origin-Resource-Policy", "cross-origin");

    res.set(
      "Cache-Control",
      image.isPublic ? "public, max-age=300" : "private, no-store",
    );

    res.send(image.data);
  });

  // افزودن تصویر به مزایده
  router.post(
    "/:id/images",
    auth.requirePermission("auctions.update_own"),
    express.raw({
      type: ["image/jpeg", "image/png", "image/webp"],
      limit: "300kb",
    }),
    async (req, res) => {
      const data: unknown = req.body;

      if (!Buffer.isBuffer(data)) {
        throw new AppError(415, "INVALID_IMAGE", messages.invalidImage);
      }

      res
        .status(201)
        .json(
          await service.addImage(parseId(req.params.id), getUser(res)!, data),
        );
    },
  );

  // حذف تصویر مزایده
  router.delete(
    "/:id/images/:n",
    auth.requirePermission("auctions.update_own"),
    async (req, res) => {
      await service.removeImage(
        parseId(req.params.id),
        parsePosition(req.params.n),
        getUser(res)!,
      );

      res.status(204).end();
    },
  );

  // حذف مزایده
  router.delete(
    "/:id",
    auth.requirePermission("auctions.delete_own"),
    async (req, res) => {
      await service.remove(parseId(req.params.id), getUser(res)!);

      res.status(204).end();
    },
  );

  return router;
};

export const createSellerAuctionsRouter = ({ service, auth }: Deps) => {
  const router = Router();

  router.get(
    "/auctions",
    auth.requirePermission("auctions.view_own"),
    async (_req, res) => {
      res.json({ items: await service.listMine(getUser(res)!) });
    },
  );

  return router;
};

export const createAdminAuctionsRouter = ({ service, auth }: Deps) => {
  const router = Router();

  router.get(
    "/auctions/pending",
    auth.requirePermission("auctions.review"),
    async (_req, res) => {
      res.json({ items: await service.listPending() });
    },
  );

  router.post(
    "/auctions/:id/decision",
    auth.requirePermission("auctions.review"),
    async (req, res) => {
      const input = parseWith(decisionSchema, req.body);

      res.json({
        auction: await service.decide(
          parseId(req.params.id),
          getUser(res)!,
          input,
        ),
      });
    },
  );

  // حذف مدیریتی مزایده فعال
  router.post(
    "/auctions/:id/remove",
    auth.requirePermission("auctions.remove"),
    async (req, res) => {
      const { reason } = parseWith(removeSchema, req.body);

      res.json({
        auction: await service.adminRemove(
          parseId(req.params.id),
          getUser(res)!,
          reason,
        ),
      });
    },
  );

  return router;
};

export const createMeRouter = ({ service, auth }: Deps) => {
  const router = Router();

  router.get(
    "/bids",
    auth.requirePermission("bids.view_own"),
    async (_req, res) => {
      res.json({ items: await service.listMyBids(getUser(res)!) });
    },
  );

  return router;
};
