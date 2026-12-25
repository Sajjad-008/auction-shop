import type { PublicUser } from "../identity/service.js";
import type { DashboardRepository } from "./repository.js";
import type { OrderListQuery } from "./schemas.js";

export const createDashboardService = (repo: DashboardRepository) => ({
  async adminStats() {
    const s = await repo.adminStats();
    return {
      users: {
        total: s.users.total,
        suspended: s.users.suspended,
        byRole: s.roles,
      },
      auctions: { active: s.active, byStatus: s.auctions },
      pendingImages: s.pendingImages,
      orders: s.orders,
      bidsPerDay: s.bidsPerDay,
    };
  },

  sellerStats: (user: PublicUser) => repo.sellerStats(user.id),

  async buyerStats(user: PublicUser) {
    const s = await repo.buyerStats(user.id);
    return {
      bidsPlaced: s.bidsPlaced,
      leading: s.leading,
      outbid: s.outbid,
      orders: s.orders,
      favorites: s.favorites,
      unreadNotifications: s.unread,
    };
  },

  async listOrders(query: OrderListQuery) {
    const { rows, total } = await repo.listOrders(query);
    return {
      items: rows.map((r) => ({
        id: r.id,
        auctionId: r.auction_id,
        title: r.title,
        amount: r.amount,
        status: r.status,
        dueAt: r.due_at ? r.due_at.toISOString() : null,
        round: r.round,
        winnerName: r.winner_name,
        sellerName: r.seller_name,
      })),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  },
});

export type DashboardService = ReturnType<typeof createDashboardService>;
