import type { Generated, Selectable } from "kysely";

export type Role = "buyer" | "seller" | "admin" | "support" | "moderator";
export type UserStatus = "active" | "suspended";
export type AuctionStatus = "pending_review" | "rejected" | "running";
export type BidStatus = "active" | "void";
export type SettlementStatus =
  | "awaiting_payment"
  | "paid"
  | "shipped"
  | "completed"
  | "defaulted";
export type PaymentStatus = "pending" | "succeeded" | "failed";
export type GatewayOutcome = "success" | "failure";

export type TicketStatus = "open" | "answered" | "closed";

export type ImageReviewStatus = "pending" | "approved" | "rejected";
export type TermKind = "weapons" | "drugs" | "adult" | "illegal" | "weak";

export interface UsersTable {
  id: Generated<number>;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  status: Generated<UserStatus>;
  created_at: Generated<Date>;
}

export interface SessionsTable {
  id: string;
  user_id: number;
  expires_at: Date;
  created_at: Generated<Date>;
}

export interface CategoriesTable {
  id: Generated<number>;
  slug: string;
  name: string;
  parent_id: number | null;
  position: Generated<number>;
  is_active: Generated<boolean>;
  path: Generated<string>;
  depth: Generated<number>;
}

export interface AuctionsTable {
  id: Generated<number>;
  seller_id: number;
  category_id: number;
  title: string;
  description: string;
  search_text: string;
  start_price: number;
  bid_step: number;
  duration_minutes: number;
  status: AuctionStatus;
  review_reason: string | null;
  reviewed_by: number | null;
  reviewed_at: Date | null;
  has_image: Generated<boolean>;
  highest_bid: number | null;
  highest_bidder_id: number | null;
  bid_count: Generated<number>;
  created_at: Generated<Date>;
  published_at: Date | null;
  end_at: Date | null;
  round: Generated<number>;
  hidden_at: Date | null;
  cover_position: number | null;
  edited_at: Date | null;
  ending_notified_round: Generated<number>;
}

export interface AuctionImagesTable {
  id: Generated<number>;
  auction_id: number;
  position: number;
  content_type: string;
  data: Buffer;
  content_hash: string;
  review_status: Generated<ImageReviewStatus>;
  review_reason: string | null;
  reviewed_by: number | null;
  reviewed_at: Date | null;
}

export interface ImageBlocklistTable {
  content_hash: string;
  reason: string;
  created_by: number | null;
  created_at: Generated<Date>;
}

export interface ModerationTermsTable {
  id: Generated<number>;
  kind: TermKind;
  term: string;
  normalized: string;
  created_by: number | null;
  created_at: Generated<Date>;
}

export interface FavoritesTable {
  user_id: number;
  auction_id: number;
  created_at: Generated<Date>;
}

export type NotificationType =
  | "bid"
  | "outbid"
  | "ending"
  | "won"
  | "support"
  | "system";

export interface NotificationsTable {
  id: Generated<number>;
  user_id: number;
  type: NotificationType;
  title: string;
  text: string;
  link: string | null;
  read_at: Date | null;
  created_at: Generated<Date>;
}

export interface BidsTable {
  id: Generated<number>;
  auction_id: number;
  user_id: number;
  amount: number;
  status: Generated<BidStatus>;
  created_at: Generated<Date>;
}

export type PenaltyStatus = "unpaid" | "paid" | "waived";

export interface PenaltiesTable {
  id: Generated<number>;
  user_id: number;
  settlement_id: number;
  auction_id: number;
  amount: number;
  rate_percent: number;
  status: Generated<PenaltyStatus>;
  created_at: Generated<Date>;
  paid_at: Date | null;
  waived_by: number | null;
  waived_at: Date | null;
  waive_reason: string | null;
}

export interface TicketsTable {
  id: Generated<number>;
  user_id: number;
  category: string;
  title: string;
  status: Generated<TicketStatus>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface TicketMessagesTable {
  id: Generated<number>;
  ticket_id: number;
  author_id: number;
  from_support: boolean;
  body: string;
  created_at: Generated<Date>;
}

export interface TicketImagesTable {
  id: Generated<number>;
  message_id: number;
  position: number;
  content_type: string;
  data: Buffer;
}

export interface AuditLogTable {
  id: Generated<number>;
  actor_id: number;
  action: string;
  target_type: string;
  target_id: number | null;
  detail: string | null;
  created_at: Generated<Date>;
}

export interface PermissionsTable {
  key: string;
  group_key: string;
  description: string;
}

export interface RolesTable {
  id: Generated<number>;
  key: string;
  name: string;
  description: Generated<string>;
  is_system: Generated<boolean>;
  is_active: Generated<boolean>;
  created_at: Generated<Date>;
}

export interface RolePermissionsTable {
  role_id: number;
  permission_key: string;
}

export interface UserRolesTable {
  user_id: number;
  role_id: number;
  assigned_by: number | null;
  created_at: Generated<Date>;
}

export interface Database {
  users: UsersTable;
  sessions: SessionsTable;
  categories: CategoriesTable;
  auctions: AuctionsTable;
  auction_images: AuctionImagesTable;
  image_blocklist: ImageBlocklistTable;
  moderation_terms: ModerationTermsTable;
  favorites: FavoritesTable;
  notifications: NotificationsTable;
  bids: BidsTable;
  idempotency_keys: IdempotencyKeysTable;
  settlements: SettlementsTable;
  payments: PaymentsTable;
  penalties: PenaltiesTable;
  tickets: TicketsTable;
  ticket_messages: TicketMessagesTable;
  ticket_images: TicketImagesTable;
  audit_log: AuditLogTable;
  permissions: PermissionsTable;
  roles: RolesTable;
  role_permissions: RolePermissionsTable;
  user_roles: UserRolesTable;
}

export interface SettlementsTable {
  id: Generated<number>;
  auction_id: number;
  seller_id: number;
  winner_id: number;
  amount: number;
  status: SettlementStatus;
  due_at: Date;
  created_at: Generated<Date>;
  recipient_name: string | null;
  phone: string | null;
  postal_code: string | null;
  address: string | null;
  paid_at: Date | null;
  shipped_at: Date | null;
  completed_at: Date | null;
  round: Generated<number>;
  purged_at: Date | null;
}

export interface PaymentsTable {
  id: Generated<number>;
  settlement_id: number | null;
  gateway: string;
  gateway_reference: string;
  gateway_outcome: GatewayOutcome | null;
  amount: number;
  status: Generated<PaymentStatus>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  penalty_id: number | null;
}

export type UserRow = Selectable<UsersTable>;
export type AuctionRow = Selectable<AuctionsTable>;
export type CategoryRow = Selectable<CategoriesTable>;

export interface IdempotencyKeysTable {
  user_id: number;
  key: string;
  fingerprint: string;
  response: string | null;
  created_at: Generated<Date>;
}
