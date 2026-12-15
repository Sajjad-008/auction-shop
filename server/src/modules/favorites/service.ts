import { AppError, messages } from "../../errors.js";
import { toSummary } from "../auctions/service.js";
import type { PublicUser } from "../identity/service.js";
import type { FavoritesRepository } from "./repository.js";

export const createFavoritesService = (repo: FavoritesRepository) => ({
  async list(user: PublicUser) {
    return (await repo.list(user.id)).map(toSummary);
  },

  async add(user: PublicUser, auctionId: number): Promise<void> {
    if (!(await repo.add(user.id, auctionId))) {
      throw new AppError(404, "AUCTION_NOT_FOUND", messages.auctionNotFound);
    }
  },

  async remove(user: PublicUser, auctionId: number): Promise<void> {
    await repo.remove(user.id, auctionId);
  },
});

export type FavoritesService = ReturnType<typeof createFavoritesService>;
