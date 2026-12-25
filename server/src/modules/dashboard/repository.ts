import { sql } from "kysely";
import type { Kysely } from "kysely";
import type { Database } from "../../db/types.js";

export interface CountItem {
  key: string;
  n: number;
}
export interface MoneyItem extends CountItem {
  amount: number;
}
export interface DayItem {
  day: string;
  n: number;
}

export interface OrderRecord {
  id: number;
  auction_id: number;
  title: string;
  amount: number;
  status: string;
  due_at: Date | null;
  round: number;
  winner_name: string;
  seller_name: string;
}

export interface DashboardRepository {
  adminStats(): Promise<{
    users: { total: number; suspended: number };
    roles: CountItem[];
    auctions: CountItem[];
    active: number;
    pendingImages: number;
    orders: MoneyItem[];
    bidsPerDay: DayItem[];
  }>;
  sellerStats(sellerId: number): Promise<{
    auctions: CountItem[];
    totalBids: number;
    orders: MoneyItem[];
    bidsPerDay: DayItem[];
  }>;
  buyerStats(userId: number): Promise<{
    bidsPlaced: number;
    leading: number;
    outbid: number;
    orders: CountItem[];
    favorites: number;
    unread: number;
  }>;
  listOrders(filters: {
    status?: string;
    page: number;
    pageSize: number;
  }): Promise<{ rows: OrderRecord[]; total: number }>;
}

export const createDashboardRepository = (
  db: Kysely<Database>,
): DashboardRepository => {
  const one = async <T extends object>(
    query: ReturnType<typeof sql<T>>,
  ): Promise<T> => (await query.execute(db)).rows[0];
  const many = async <T extends object>(
    query: ReturnType<typeof sql<T>>,
  ): Promise<T[]> => (await query.execute(db)).rows;

  return {
    async adminStats() {
      const [users, roles, auctions, active, images, orders, days] =
        await Promise.all([
          one(sql<{ total: number; suspended: number }>`
          select count(*)::int as total, (count(*) filter (where status = 'suspended'))::int as suspended from users`),
          many(sql<CountItem>`
          select r.key as key, count(*)::int as n from user_roles ur join roles r on r.id = ur.role_id
          group by r.key order by r.key`),
          many(
            sql<CountItem>`select status as key, count(*)::int as n from auctions group by status order by status`,
          ),
          one(sql<{ n: number }>`
          select count(*)::int as n from auctions
          where status = 'running' and hidden_at is null and end_at > now()`),
          one(
            sql<{
              n: number;
            }>`select count(*)::int as n from auction_images where review_status = 'pending'`,
          ),
          many(sql<MoneyItem>`
          select status as key, count(*)::int as n, coalesce(sum(amount), 0)::bigint as amount
          from settlements group by status order by status`),
          many(sql<DayItem>`
          select to_char(d, 'YYYY-MM-DD') as day, count(b.user_id)::int as n
          from generate_series(current_date - 6, current_date, interval '1 day') as d
          left join bids b on b.created_at >= d and b.created_at < d + interval '1 day' and b.status = 'active'
          group by d order by d`),
        ]);
      return {
        users,
        roles,
        auctions,
        active: active.n,
        pendingImages: images.n,
        orders,
        bidsPerDay: days,
      };
    },

    async sellerStats(sellerId) {
      const [auctions, bids, orders, days] = await Promise.all([
        many(sql<CountItem>`
          select status as key, count(*)::int as n from auctions where seller_id = ${sellerId}
          group by status order by status`),
        one(
          sql<{
            n: number;
          }>`select coalesce(sum(bid_count), 0)::int as n from auctions where seller_id = ${sellerId}`,
        ),
        many(sql<MoneyItem>`
          select status as key, count(*)::int as n, coalesce(sum(amount), 0)::bigint as amount
          from settlements where seller_id = ${sellerId} group by status order by status`),
        many(sql<DayItem>`
          select to_char(d, 'YYYY-MM-DD') as day, count(b.user_id)::int as n
          from generate_series(current_date - 6, current_date, interval '1 day') as d
          left join bids b on b.created_at >= d and b.created_at < d + interval '1 day' and b.status = 'active'
            and b.auction_id in (select id from auctions where seller_id = ${sellerId})
          group by d order by d`),
      ]);
      return { auctions, totalBids: bids.n, orders, bidsPerDay: days };
    },

    async buyerStats(userId) {
      const [placed, leading, outbid, orders, favorites, unread] =
        await Promise.all([
          one(
            sql<{
              n: number;
            }>`select count(*)::int as n from bids where user_id = ${userId} and status = 'active'`,
          ),
          one(sql<{ n: number }>`
          select count(*)::int as n from auctions
          where status = 'running' and end_at > now() and highest_bidder_id = ${userId}`),
          one(sql<{ n: number }>`
          select count(distinct a.id)::int as n from auctions a join bids b on b.auction_id = a.id
          where b.user_id = ${userId} and b.status = 'active' and a.status = 'running' and a.end_at > now()
            and a.highest_bidder_id is distinct from ${userId}`),
          many(sql<CountItem>`
          select status as key, count(*)::int as n from settlements where winner_id = ${userId}
          group by status order by status`),
          one(
            sql<{
              n: number;
            }>`select count(*)::int as n from favorites where user_id = ${userId}`,
          ),
          one(
            sql<{
              n: number;
            }>`select count(*)::int as n from notifications where user_id = ${userId} and read_at is null`,
          ),
        ]);
      return {
        bidsPlaced: placed.n,
        leading: leading.n,
        outbid: outbid.n,
        orders,
        favorites: favorites.n,
        unread: unread.n,
      };
    },

    async listOrders({ status, page, pageSize }) {
      const filter = status ?? null;
      const rows = await many(sql<OrderRecord>`
        select s.id, s.auction_id, a.title, s.amount, s.status, s.due_at, s.round,
               w.name as winner_name, sl.name as seller_name
        from settlements s
        join auctions a on a.id = s.auction_id
        join users w on w.id = s.winner_id
        join users sl on sl.id = s.seller_id
        where (${filter}::text is null or s.status = ${filter}::text)
        order by s.id desc
        limit ${pageSize} offset ${(page - 1) * pageSize}`);
      const counted = await one(sql<{ n: number }>`
        select count(*)::int as n from settlements s where (${filter}::text is null or s.status = ${filter}::text)`);
      return { rows, total: counted.n };
    },
  };
};
