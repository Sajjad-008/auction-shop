// نقش‌ها داده‌اند (جدول roles)؛ کلید نقش یک رشته‌ی دلخواه است
export type Role = string;

export interface User {
  name: string;
  email: string;
  role: Role; // نقش اصلی؛ فقط برای نمایش و پنل پیش‌فرض
  roles: Role[];
  permissions: string[];
}

export type AuctionStatus = "pending_review" | "rejected" | "running";
export type MyStatus = "leading" | "outbid" | "won" | "lost";

export type ImageReviewStatus = "pending" | "approved" | "rejected";
export type TermKind = "weapons" | "drugs" | "adult" | "illegal" | "weak";

export interface AdminImage {
  id: number;
  auctionId: number;
  auctionTitle: string;
  sellerName: string;
  position: number;
  status: ImageReviewStatus;
  reason: string | null;
  url: string;
}

export interface ModerationTerm {
  id: number;
  kind: TermKind;
  term: string;
}

export interface Auction {
  id: number;
  title: string;
  category: string;
  categoryName: string;
  image: string | null;
  startPrice: number;
  bidStep: number;
  currentPrice: number;
  bidCount: number;
  endAt: string | null;
  status: AuctionStatus;
  createdAt: string;
  round: number;
  archived: boolean;
}

export interface Bid {
  user: string;
  amount: number;
  at: string;
  mine: boolean;
}

export interface AuctionDetail extends Auction {
  description: string;
  durationMinutes: number;
  minNextBid: number;
  isOwner: boolean;
  reviewReason: string | null;
  myStatus: MyStatus | null;
  bids: Bid[];
  images: string[];
  imageStatuses: ImageReviewStatus[];
  editedAt: string | null;
}

export interface MyBidItem extends Omit<Auction, "status"> {
  status: MyStatus;
  myBestBid: number;
}

export interface SellerAuction extends Auction {
  reviewReason: string | null;
}

export interface PendingAuction {
  id: number;
  title: string;
  description: string;
  category: string;
  categoryName: string;
  sellerName: string;
  createdAt: string;
}

export interface NewAuctionInput {
  title: string;
  category: string;
  description: string;
  startPrice: number;
  bidStep: number;
  durationMinutes: number;
}

export type NotificationType =
  | "bid"
  | "outbid"
  | "ending"
  | "won"
  | "support"
  | "system";

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  text: string;
  at: string;
  read: boolean;
  link: string | null;
}

export interface NotificationsApi {
  items: AppNotification[];
  unread: number;
  markRead: (id: string) => void;
  markAllRead: () => void;
  remove: (id: string) => void;
}

export type TicketStatus = "open" | "answered" | "closed";
export type TicketCategoryKey = "technical" | "auction" | "account" | "other";

export interface TicketSummary {
  id: number;
  category: TicketCategoryKey;
  title: string;
  status: TicketStatus;
  updatedAt: string;
  userName?: string;
}

export interface TicketMessage {
  id: number;
  fromSupport: boolean;
  authorName: string;
  text: string;
  images: string[];
  at: string;
}

export interface TicketDetail extends TicketSummary {
  createdAt: string;
  messages: TicketMessage[];
}

export interface NewTicketInput {
  category: TicketCategoryKey;
  title: string;
  message: string;
  images?: string[];
}

export interface AppContext {
  user: User | null;
  favorites: number[];
  toggleFavorite: (id: number) => void;
  notifications: NotificationsApi;
}

export interface Option<K extends string = string> {
  key: K;
  label: string;
}

export type SettlementStatus =
  | "awaiting_payment"
  | "paid"
  | "shipped"
  | "completed"
  | "defaulted";

export interface ShippingAddress {
  recipientName: string;
  phone: string;
  postalCode: string;
  address: string;
}

export interface Settlement {
  id: number;
  auctionId: number;
  auctionTitle: string;
  amount: number;
  status: SettlementStatus;
  dueAt: string;
  createdAt: string;
  paidAt: string | null;
  shippedAt: string | null;
  completedAt: string | null;
  hasAddress: boolean;
  address: ShippingAddress | null;
  round: number;
  addressPurged: boolean;
}

export interface PaymentInfo {
  reference: string;
  amount: number;
  status: "pending" | "succeeded" | "failed";
  auctionTitle: string;
  kind: "settlement" | "penalty";
  settlementId: number | null;
  penaltyId: number | null;
}

export type PenaltyStatus = "unpaid" | "paid" | "waived";

export interface Penalty {
  id: number;
  auctionId: number;
  auctionTitle: string;
  amount: number;
  ratePercent: number;
  status: PenaltyStatus;
  createdAt: string;
  paidAt: string | null;
  waiveReason: string | null;
}

export interface AdminPenalty extends Penalty {
  userId: number;
  userName: string;
  userEmail: string;
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  roles: UserRoleChip[];
  status: "active" | "suspended";
  createdAt: string;
}

export interface AuditEntry {
  id: number;
  actorName: string;
  action: string;
  targetType: string;
  targetId: number | null;
  detail: string | null;
  at: string;
}

export interface Category {
  slug: string;
  name: string;
  parentSlug: string | null;
  depth: number;
  count: number;
}

export interface AdminCategory {
  slug: string;
  name: string;
  parentSlug: string | null;
  depth: number;
  isActive: boolean;
  position: number;
  childCount: number;
  auctionCount: number;
}

export interface PermissionInfo {
  key: string;
  group: string;
  description: string;
}

export interface RoleInfo {
  id: number;
  key: Role;
  name: string;
  description: string;
  isSystem: boolean;
  isActive: boolean;
  permissions: string[];
  userCount: number;
}

export interface UserRoleChip {
  id: number;
  key: Role;
  name: string;
  active: boolean;
}

export interface CountItem {
  key: string;
  n: number;
}
export interface MoneyItem extends CountItem {
  amount: number;
}
export interface DayCount {
  day: string;
  n: number;
}

export interface AdminStats {
  users: { total: number; suspended: number; byRole: CountItem[] };
  auctions: { active: number; byStatus: CountItem[] };
  pendingImages: number;
  orders: MoneyItem[];
  bidsPerDay: DayCount[];
}

export interface SellerStats {
  auctions: CountItem[];
  totalBids: number;
  orders: MoneyItem[];
  bidsPerDay: DayCount[];
}

export interface BuyerStats {
  bidsPlaced: number;
  leading: number;
  outbid: number;
  orders: CountItem[];
  favorites: number;
  unreadNotifications: number;
}

export interface AdminOrder {
  id: number;
  auctionId: number;
  title: string;
  amount: number;
  status: string;
  dueAt: string | null;
  round: number;
  winnerName: string;
  sellerName: string;
}
