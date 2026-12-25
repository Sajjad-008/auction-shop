# طراحی پایگاه داده

## ۱. انتخاب موتور

استاد SQLite را مجاز دانسته است، نه اجباری. ما **PostgreSQL** را انتخاب کردیم (ADR-0006) چون:

- پیشنهاد هم‌زمان باید اتمی باشد؛ به‌روزرسانی شرطی و قفل ردیف در تراکنش (`SELECT … FOR UPDATE`) در PostgreSQL قابل اتکاست.
- محدودیت‌های `CHECK` و کلید خارجی و ایندکس یکتای تعویق‌پذیر (`DEFERRABLE`) لازم داشتیم.
- روی سرور واقعی چند فرایند به یک دیتابیس می‌نویسند.

طراحی تا حد امکان به SQL استاندارد نزدیک نگه داشته شده است. نکته‌های وابسته به PostgreSQL که در مهاجرت به موتور دیگر باید جایگزین شوند: ستون‌های `GENERATED ALWAYS AS IDENTITY`، نوع `timestamptz` و `bytea`، تریگر `assign_signup_role` (plpgsql)، قید یکتای تعویق‌پذیر روی `auction_images` و `ILIKE` در جستجوی کاربران.

## ۲. اصول

1. هر جدول کلید اصلی صحیح خودافزا دارد، مگر جدول‌های واسط (کلید اصلی ترکیبی) و `permissions` (کلید متنی).
2. زمان‌ها `timestamptz` و مبلغ‌ها عدد صحیح تومان هستند (بدون اعشار).
3. وضعیت‌ها متن با قید `CHECK` هستند، نه نوع enum، تا افزودن وضعیت جدید آسان باشد.
4. رمز و توکن هرگز خام ذخیره نمی‌شود (رمز با scrypt، توکن نشست با SHA-256).
5. مهاجرت‌ها فقط به جلو و با نام تاریخ‌دار هستند (`server/src/db/migrations`).
6. نقش‌ها و مجوزها داده‌اند، پس افزودن نقش یا واگذاری مسئولیت نیاز به تغییر کد ندارد.

## ۳. گروه‌های جدول

| گروه          | جدول‌ها                                                                       | هدف                                |
| ------------- | ----------------------------------------------------------------------------- | ---------------------------------- |
| هویت و دسترسی | `users`، `sessions`، `roles`، `permissions`، `role_permissions`، `user_roles` | حساب‌ها، نشست‌ها و RBAC            |
| فهرست         | `categories`، `auctions`، `auction_images`                                    | دسته‌ی درختی، مزایده‌ها و تصویرها  |
| مزایده‌گری    | `bids`، `idempotency_keys`                                                    | پیشنهادها و جلوگیری از ثبت تکراری  |
| تسویه         | `settlements`، `payments`، `penalties`                                        | برنده، پرداخت و جریمه              |
| ارتباط        | `tickets`، `ticket_messages`، `ticket_images`، `notifications`، `favorites`   | پشتیبانی، اعلان و علاقه‌مندی       |
| ایمنی محتوا   | `moderation_terms`، `image_blocklist`                                         | عبارت‌های ممنوع و فهرست سیاه تصویر |
| نظارت         | `audit_log`                                                                   | تاریخچه‌ی اقدام‌های مدیریتی        |

توضیح جدول‌های کلیدی:

- **`users`**: ستون `role` فقط «نقش هنگام ثبت‌نام» است؛ دسترسی همیشه از `user_roles` می‌آید. ستون `status` برای مسدودسازی است.
- **`roles`**: ستون `is_system` از حذف نقش‌های اصلی جلوگیری می‌کند و `is_active` نقش را بدون حذف خاموش می‌کند.
- **`auctions`**: ستون‌های `highest_bid`، `highest_bidder_id` و `bid_count` برای خواندن سریع نگه‌داری می‌شوند و فقط در تراکنش ثبت پیشنهاد تغییر می‌کنند. `round` شماره‌ی دور بازگشایی است. `cover_position` تصویر اصلیِ تأییدشده را نشان می‌دهد.
- **`auction_images`**: هر تصویر وضعیت بررسی (`review_status`) و اثر انگشت `content_hash` دارد.
- **`image_blocklist`**: اثر انگشت فایل‌های ردشده؛ بارگذاری دوباره‌ی همان فایل رد می‌شود.
- **`settlements`**: برای هر مزایده و هر دور فقط یک سفارش (یکتایی `auction_id` و `round`).
- **`audit_log`**: بدون حذف و ویرایش از برنامه.

## ۴. ارتباط‌ها

| نوع               | مثال                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| یک‌به‌چند         | کاربر ← مزایده‌های فروشنده؛ مزایده ← پیشنهادها، ← تصویرها؛ دسته ← مزایده‌ها؛ تیکت ← پیام‌ها ← تصویرها                       |
| خودارجاع          | `categories.parent_id` (درخت با ستون‌های `path` و `depth` برای پرس‌وجوی زیرشاخه)                                            |
| چندبه‌چند         | کاربر ↔ نقش (`user_roles`)، نقش ↔ مجوز (`role_permissions`)، کاربر ↔ مزایده (`favorites`)، کاربر ↔ مزایده با ویژگی (`bids`) |
| نزدیک به یک‌به‌یک | مزایده ↔ سفارش در هر دور (`settlements`: یکتایی `auction_id + round`). رابطه‌ی یک‌به‌یک محض در طراحی نداریم.                |

## ۵. نمای کلی ERD

```mermaid
erDiagram
  users ||--o{ user_roles : "has"
  roles ||--o{ user_roles : "granted to"
  roles ||--o{ role_permissions : "includes"
  permissions ||--o{ role_permissions : "granted by"
  users ||--o{ sessions : "opens"
  users ||--o{ auctions : "sells"
  categories ||--o{ categories : "parent of"
  categories ||--o{ auctions : "classifies"
  auctions ||--o{ auction_images : "shows"
  auctions ||--o{ bids : "receives"
  users ||--o{ bids : "places"
  auctions ||--o{ settlements : "settled by"
  settlements ||--o{ payments : "paid by"
  users ||--o{ penalties : "owes"
  users ||--o{ favorites : "saves"
  auctions ||--o{ favorites : "saved in"
  users ||--o{ tickets : "opens"
  tickets ||--o{ ticket_messages : "contains"
  ticket_messages ||--o{ ticket_images : "attaches"
  users ||--o{ notifications : "receives"
  users ||--o{ audit_log : "acts in"
```

## ۶. ایندکس‌ها و یکپارچگی

ایندکس‌ها بر اساس الگوهای واقعی پرس‌وجو ساخته شده‌اند: فهرست عمومی (وضعیت و زمان پایان)، پیشنهادهای هر مزایده، تیکت‌های هر کاربر و وضعیت، اعلان‌های هر کاربر، `user_roles(role_id)` برای شمارش کاربران هر نقش، و `auction_images(review_status)` و `(content_hash)`. فهرست دقیق هر جدول در بخش «مرجع» زیر آمده است.

یکپارچگی: کلیدهای خارجی با `ON DELETE CASCADE` فقط جایی که فرزند بدون پدر معنا ندارد (نقش، علاقه‌مندی، اعلان، پیام‌های تیکت). مزایده و کاربر با پیشنهاد و سفارش حذف نمی‌شوند (بدون cascade).

## ۷. توسعه‌پذیری

- نقش و مجوز جدید: ردیف تازه در `roles` و `role_permissions` (نقش از پنل؛ مجوز تازه با مهاجرت و ثبت در `catalog.ts`).
- وضعیت جدید: تغییر قید `CHECK` با یک مهاجرت.
- تنظیمات سیستم (سیاست‌ها مثل مهلت پرداخت) فعلاً متغیر محیطی است؛ جدول تنظیمات کار آینده است.

## ۸. مرجع جدول‌ها (تولیدشده)

این بخش با `cd server; npm run db:doc` از خود دیتابیس ساخته می‌شود تا با پیاده‌سازی هم‌خوان بماند. دستی ویرایشش نکن.

<!-- schema:start -->

### نمودار ERD (تولیدشده از کلیدهای خارجی)

```mermaid
erDiagram
  auctions ||--o{ auction_images : "auction_id"
  users ||--o{ auction_images : "reviewed_by"
  categories ||--o{ auctions : "category_id"
  users ||--o{ auctions : "highest_bidder_id"
  users ||--o{ auctions : "reviewed_by"
  users ||--o{ auctions : "seller_id"
  users ||--o{ audit_log : "actor_id"
  auctions ||--o{ bids : "auction_id"
  users ||--o{ bids : "user_id"
  categories ||--o{ categories : "parent_id"
  auctions ||--o{ favorites : "auction_id"
  users ||--o{ favorites : "user_id"
  users ||--o{ idempotency_keys : "user_id"
  users ||--o{ image_blocklist : "created_by"
  users ||--o{ notifications : "user_id"
  penalties ||--o{ payments : "penalty_id"
  settlements ||--o{ payments : "settlement_id"
  auctions ||--o{ penalties : "auction_id"
  settlements ||--o{ penalties : "settlement_id"
  users ||--o{ penalties : "user_id"
  users ||--o{ penalties : "waived_by"
  permissions ||--o{ role_permissions : "permission_key"
  roles ||--o{ role_permissions : "role_id"
  users ||--o{ sessions : "user_id"
  auctions ||--o{ settlements : "auction_id"
  users ||--o{ settlements : "seller_id"
  users ||--o{ settlements : "winner_id"
  ticket_messages ||--o{ ticket_images : "message_id"
  tickets ||--o{ ticket_messages : "ticket_id"
  users ||--o{ ticket_messages : "author_id"
  users ||--o{ tickets : "user_id"
  roles ||--o{ user_roles : "role_id"
  users ||--o{ user_roles : "assigned_by"
  users ||--o{ user_roles : "user_id"
```

### جدول‌ها

#### `auction_images`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `auction_id` | integer | خیر | — |
| `content_type` | text | خیر | — |
| `data` | bytea | خیر | — |
| `id` | integer | خیر | — |
| `position` | integer | خیر | — |
| `review_status` | text | خیر | `'pending'::text` |
| `review_reason` | text | بله | — |
| `content_hash` | text | خیر | — |
| `reviewed_by` | integer | بله | — |
| `reviewed_at` | timestamp with time zone | بله | — |

| محدودیت | نوع | تعریف |
|---|---|---|
| `auction_images_review_status_check` | CHECK | `CHECK ((review_status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))` |
| `auction_images_auction_id_fkey` | FOREIGN KEY | `FOREIGN KEY (auction_id) REFERENCES auctions(id) ON DELETE CASCADE` |
| `auction_images_reviewed_by_fkey` | FOREIGN KEY | `FOREIGN KEY (reviewed_by) REFERENCES users(id)` |
| `auction_images_auction_id_not_null` | n | `NOT NULL auction_id` |
| `auction_images_content_hash_not_null` | n | `NOT NULL content_hash` |
| `auction_images_content_type_not_null` | n | `NOT NULL content_type` |
| `auction_images_data_not_null` | n | `NOT NULL data` |
| `auction_images_id_not_null` | n | `NOT NULL id` |
| `auction_images_position_not_null` | n | `NOT NULL "position"` |
| `auction_images_review_status_not_null` | n | `NOT NULL review_status` |
| `auction_images_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |
| `auction_images_position_unique` | UNIQUE | `UNIQUE (auction_id, "position") DEFERRABLE INITIALLY DEFERRED` |

| ایندکس | تعریف |
|---|---|
| `auction_images_hash_idx` | `CREATE INDEX auction_images_hash_idx ON public.auction_images USING btree (content_hash)` |
| `auction_images_pkey` | `CREATE UNIQUE INDEX auction_images_pkey ON public.auction_images USING btree (id)` |
| `auction_images_position_unique` | `CREATE UNIQUE INDEX auction_images_position_unique ON public.auction_images USING btree (auction_id, "position")` |
| `auction_images_review_idx` | `CREATE INDEX auction_images_review_idx ON public.auction_images USING btree (review_status, id)` |

#### `auctions`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `seller_id` | integer | خیر | — |
| `category_id` | integer | خیر | — |
| `title` | text | خیر | — |
| `description` | text | خیر | — |
| `search_text` | text | خیر | — |
| `start_price` | bigint | خیر | — |
| `bid_step` | bigint | خیر | — |
| `duration_minutes` | integer | خیر | — |
| `status` | text | خیر | — |
| `review_reason` | text | بله | — |
| `reviewed_by` | integer | بله | — |
| `reviewed_at` | timestamp with time zone | بله | — |
| `has_image` | boolean | خیر | `false` |
| `highest_bid` | bigint | بله | — |
| `highest_bidder_id` | integer | بله | — |
| `bid_count` | integer | خیر | `0` |
| `created_at` | timestamp with time zone | خیر | `now()` |
| `published_at` | timestamp with time zone | بله | — |
| `end_at` | timestamp with time zone | بله | — |
| `round` | integer | خیر | `1` |
| `hidden_at` | timestamp with time zone | بله | — |
| `cover_position` | integer | بله | — |
| `edited_at` | timestamp with time zone | بله | — |
| `ending_notified_round` | integer | خیر | `0` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `auctions_bid_step_check` | CHECK | `CHECK ((bid_step > 0))` |
| `auctions_duration_minutes_check` | CHECK | `CHECK ((duration_minutes > 0))` |
| `auctions_running_has_end` | CHECK | `CHECK (((status <> 'running'::text) OR (end_at IS NOT NULL)))` |
| `auctions_start_price_check` | CHECK | `CHECK ((start_price > 0))` |
| `auctions_status_check` | CHECK | `CHECK ((status = ANY (ARRAY['pending_review'::text, 'rejected'::text, 'running'::text])))` |
| `auctions_category_id_fkey` | FOREIGN KEY | `FOREIGN KEY (category_id) REFERENCES categories(id)` |
| `auctions_highest_bidder_id_fkey` | FOREIGN KEY | `FOREIGN KEY (highest_bidder_id) REFERENCES users(id)` |
| `auctions_reviewed_by_fkey` | FOREIGN KEY | `FOREIGN KEY (reviewed_by) REFERENCES users(id)` |
| `auctions_seller_id_fkey` | FOREIGN KEY | `FOREIGN KEY (seller_id) REFERENCES users(id)` |
| `auctions_bid_count_not_null` | n | `NOT NULL bid_count` |
| `auctions_bid_step_not_null` | n | `NOT NULL bid_step` |
| `auctions_category_id_not_null` | n | `NOT NULL category_id` |
| `auctions_created_at_not_null` | n | `NOT NULL created_at` |
| `auctions_description_not_null` | n | `NOT NULL description` |
| `auctions_duration_minutes_not_null` | n | `NOT NULL duration_minutes` |
| `auctions_ending_notified_round_not_null` | n | `NOT NULL ending_notified_round` |
| `auctions_has_image_not_null` | n | `NOT NULL has_image` |
| `auctions_id_not_null` | n | `NOT NULL id` |
| `auctions_round_not_null` | n | `NOT NULL round` |
| `auctions_search_text_not_null` | n | `NOT NULL search_text` |
| `auctions_seller_id_not_null` | n | `NOT NULL seller_id` |
| `auctions_start_price_not_null` | n | `NOT NULL start_price` |
| `auctions_status_not_null` | n | `NOT NULL status` |
| `auctions_title_not_null` | n | `NOT NULL title` |
| `auctions_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |

| ایندکس | تعریف |
|---|---|
| `auctions_category_idx` | `CREATE INDEX auctions_category_idx ON public.auctions USING btree (category_id)` |
| `auctions_pkey` | `CREATE UNIQUE INDEX auctions_pkey ON public.auctions USING btree (id)` |
| `auctions_seller_idx` | `CREATE INDEX auctions_seller_idx ON public.auctions USING btree (seller_id)` |
| `auctions_status_end_idx` | `CREATE INDEX auctions_status_end_idx ON public.auctions USING btree (status, end_at)` |

#### `audit_log`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `actor_id` | integer | خیر | — |
| `action` | text | خیر | — |
| `target_type` | text | خیر | — |
| `target_id` | integer | بله | — |
| `detail` | text | بله | — |
| `created_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `audit_log_actor_id_fkey` | FOREIGN KEY | `FOREIGN KEY (actor_id) REFERENCES users(id)` |
| `audit_log_action_not_null` | n | `NOT NULL action` |
| `audit_log_actor_id_not_null` | n | `NOT NULL actor_id` |
| `audit_log_created_at_not_null` | n | `NOT NULL created_at` |
| `audit_log_id_not_null` | n | `NOT NULL id` |
| `audit_log_target_type_not_null` | n | `NOT NULL target_type` |
| `audit_log_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |

| ایندکس | تعریف |
|---|---|
| `audit_log_pkey` | `CREATE UNIQUE INDEX audit_log_pkey ON public.audit_log USING btree (id)` |

#### `bids`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `auction_id` | integer | خیر | — |
| `user_id` | integer | خیر | — |
| `amount` | bigint | خیر | — |
| `status` | text | خیر | `'active'::text` |
| `created_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `bids_amount_check` | CHECK | `CHECK ((amount > 0))` |
| `bids_status_check` | CHECK | `CHECK ((status = ANY (ARRAY['active'::text, 'void'::text])))` |
| `bids_auction_id_fkey` | FOREIGN KEY | `FOREIGN KEY (auction_id) REFERENCES auctions(id) ON DELETE CASCADE` |
| `bids_user_id_fkey` | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES users(id)` |
| `bids_amount_not_null` | n | `NOT NULL amount` |
| `bids_auction_id_not_null` | n | `NOT NULL auction_id` |
| `bids_created_at_not_null` | n | `NOT NULL created_at` |
| `bids_id_not_null` | n | `NOT NULL id` |
| `bids_status_not_null` | n | `NOT NULL status` |
| `bids_user_id_not_null` | n | `NOT NULL user_id` |
| `bids_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |

| ایندکس | تعریف |
|---|---|
| `bids_auction_amount_active_unique` | `CREATE UNIQUE INDEX bids_auction_amount_active_unique ON public.bids USING btree (auction_id, amount) WHERE (status = 'active'::text)` |
| `bids_auction_idx` | `CREATE INDEX bids_auction_idx ON public.bids USING btree (auction_id, created_at)` |
| `bids_pkey` | `CREATE UNIQUE INDEX bids_pkey ON public.bids USING btree (id)` |

#### `categories`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `slug` | text | خیر | — |
| `name` | text | خیر | — |
| `parent_id` | integer | بله | — |
| `position` | integer | خیر | `0` |
| `is_active` | boolean | خیر | `true` |
| `path` | text | خیر | `''::text` |
| `depth` | integer | خیر | `1` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `categories_depth_check` | CHECK | `CHECK (((depth >= 1) AND (depth <= 4)))` |
| `categories_parent_id_fkey` | FOREIGN KEY | `FOREIGN KEY (parent_id) REFERENCES categories(id)` |
| `categories_depth_not_null` | n | `NOT NULL depth` |
| `categories_id_not_null` | n | `NOT NULL id` |
| `categories_is_active_not_null` | n | `NOT NULL is_active` |
| `categories_name_not_null` | n | `NOT NULL name` |
| `categories_path_not_null` | n | `NOT NULL path` |
| `categories_position_not_null` | n | `NOT NULL "position"` |
| `categories_slug_not_null` | n | `NOT NULL slug` |
| `categories_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |
| `categories_slug_key` | UNIQUE | `UNIQUE (slug)` |

| ایندکس | تعریف |
|---|---|
| `categories_pkey` | `CREATE UNIQUE INDEX categories_pkey ON public.categories USING btree (id)` |
| `categories_slug_key` | `CREATE UNIQUE INDEX categories_slug_key ON public.categories USING btree (slug)` |

#### `favorites`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `user_id` | integer | خیر | — |
| `auction_id` | integer | خیر | — |
| `created_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `favorites_auction_id_fkey` | FOREIGN KEY | `FOREIGN KEY (auction_id) REFERENCES auctions(id) ON DELETE CASCADE` |
| `favorites_user_id_fkey` | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| `favorites_auction_id_not_null` | n | `NOT NULL auction_id` |
| `favorites_created_at_not_null` | n | `NOT NULL created_at` |
| `favorites_user_id_not_null` | n | `NOT NULL user_id` |
| `favorites_pk` | PRIMARY KEY | `PRIMARY KEY (user_id, auction_id)` |

| ایندکس | تعریف |
|---|---|
| `favorites_pk` | `CREATE UNIQUE INDEX favorites_pk ON public.favorites USING btree (user_id, auction_id)` |

#### `idempotency_keys`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `user_id` | integer | خیر | — |
| `key` | text | خیر | — |
| `fingerprint` | text | خیر | — |
| `response` | text | بله | — |
| `created_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `idempotency_keys_user_id_fkey` | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| `idempotency_keys_created_at_not_null` | n | `NOT NULL created_at` |
| `idempotency_keys_fingerprint_not_null` | n | `NOT NULL fingerprint` |
| `idempotency_keys_key_not_null` | n | `NOT NULL key` |
| `idempotency_keys_user_id_not_null` | n | `NOT NULL user_id` |
| `idempotency_keys_pk` | PRIMARY KEY | `PRIMARY KEY (user_id, key)` |

| ایندکس | تعریف |
|---|---|
| `idempotency_keys_pk` | `CREATE UNIQUE INDEX idempotency_keys_pk ON public.idempotency_keys USING btree (user_id, key)` |

#### `image_blocklist`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `content_hash` | text | خیر | — |
| `reason` | text | خیر | — |
| `created_by` | integer | بله | — |
| `created_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `image_blocklist_created_by_fkey` | FOREIGN KEY | `FOREIGN KEY (created_by) REFERENCES users(id)` |
| `image_blocklist_content_hash_not_null` | n | `NOT NULL content_hash` |
| `image_blocklist_created_at_not_null` | n | `NOT NULL created_at` |
| `image_blocklist_reason_not_null` | n | `NOT NULL reason` |
| `image_blocklist_pkey` | PRIMARY KEY | `PRIMARY KEY (content_hash)` |

| ایندکس | تعریف |
|---|---|
| `image_blocklist_pkey` | `CREATE UNIQUE INDEX image_blocklist_pkey ON public.image_blocklist USING btree (content_hash)` |

#### `moderation_terms`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `kind` | text | خیر | — |
| `term` | text | خیر | — |
| `normalized` | text | خیر | — |
| `created_by` | integer | بله | — |
| `created_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `moderation_terms_kind_check` | CHECK | `CHECK ((kind = ANY (ARRAY['weapons'::text, 'drugs'::text, 'adult'::text, 'illegal'::text, 'weak'::text])))` |
| `moderation_terms_created_at_not_null` | n | `NOT NULL created_at` |
| `moderation_terms_id_not_null` | n | `NOT NULL id` |
| `moderation_terms_kind_not_null` | n | `NOT NULL kind` |
| `moderation_terms_normalized_not_null` | n | `NOT NULL normalized` |
| `moderation_terms_term_not_null` | n | `NOT NULL term` |
| `moderation_terms_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |
| `moderation_terms_normalized_key` | UNIQUE | `UNIQUE (normalized)` |

| ایندکس | تعریف |
|---|---|
| `moderation_terms_normalized_key` | `CREATE UNIQUE INDEX moderation_terms_normalized_key ON public.moderation_terms USING btree (normalized)` |
| `moderation_terms_pkey` | `CREATE UNIQUE INDEX moderation_terms_pkey ON public.moderation_terms USING btree (id)` |

#### `notifications`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `user_id` | integer | خیر | — |
| `type` | text | خیر | — |
| `title` | text | خیر | — |
| `text` | text | خیر | — |
| `link` | text | بله | — |
| `read_at` | timestamp with time zone | بله | — |
| `created_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `notifications_type_check` | CHECK | `CHECK ((type = ANY (ARRAY['bid'::text, 'outbid'::text, 'ending'::text, 'won'::text, 'support'::text, 'system'::text])))` |
| `notifications_user_id_fkey` | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| `notifications_created_at_not_null` | n | `NOT NULL created_at` |
| `notifications_id_not_null` | n | `NOT NULL id` |
| `notifications_text_not_null` | n | `NOT NULL text` |
| `notifications_title_not_null` | n | `NOT NULL title` |
| `notifications_type_not_null` | n | `NOT NULL type` |
| `notifications_user_id_not_null` | n | `NOT NULL user_id` |
| `notifications_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |

| ایندکس | تعریف |
|---|---|
| `notifications_pkey` | `CREATE UNIQUE INDEX notifications_pkey ON public.notifications USING btree (id)` |
| `notifications_user_idx` | `CREATE INDEX notifications_user_idx ON public.notifications USING btree (user_id, id)` |

#### `payments`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `settlement_id` | integer | بله | — |
| `gateway` | text | خیر | — |
| `gateway_reference` | text | خیر | — |
| `gateway_outcome` | text | بله | — |
| `amount` | bigint | خیر | — |
| `status` | text | خیر | `'pending'::text` |
| `created_at` | timestamp with time zone | خیر | `now()` |
| `updated_at` | timestamp with time zone | خیر | `now()` |
| `penalty_id` | integer | بله | — |

| محدودیت | نوع | تعریف |
|---|---|---|
| `payments_amount_check` | CHECK | `CHECK ((amount > 0))` |
| `payments_gateway_outcome_check` | CHECK | `CHECK ((gateway_outcome = ANY (ARRAY['success'::text, 'failure'::text])))` |
| `payments_one_target` | CHECK | `CHECK ((num_nonnulls(settlement_id, penalty_id) = 1))` |
| `payments_status_check` | CHECK | `CHECK ((status = ANY (ARRAY['pending'::text, 'succeeded'::text, 'failed'::text])))` |
| `payments_penalty_id_fkey` | FOREIGN KEY | `FOREIGN KEY (penalty_id) REFERENCES penalties(id)` |
| `payments_settlement_id_fkey` | FOREIGN KEY | `FOREIGN KEY (settlement_id) REFERENCES settlements(id)` |
| `payments_amount_not_null` | n | `NOT NULL amount` |
| `payments_created_at_not_null` | n | `NOT NULL created_at` |
| `payments_gateway_not_null` | n | `NOT NULL gateway` |
| `payments_gateway_reference_not_null` | n | `NOT NULL gateway_reference` |
| `payments_id_not_null` | n | `NOT NULL id` |
| `payments_status_not_null` | n | `NOT NULL status` |
| `payments_updated_at_not_null` | n | `NOT NULL updated_at` |
| `payments_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |
| `payments_gateway_reference_key` | UNIQUE | `UNIQUE (gateway_reference)` |

| ایندکس | تعریف |
|---|---|
| `payments_gateway_reference_key` | `CREATE UNIQUE INDEX payments_gateway_reference_key ON public.payments USING btree (gateway_reference)` |
| `payments_one_success_per_penalty` | `CREATE UNIQUE INDEX payments_one_success_per_penalty ON public.payments USING btree (penalty_id) WHERE (status = 'succeeded'::text)` |
| `payments_one_success_per_settlement` | `CREATE UNIQUE INDEX payments_one_success_per_settlement ON public.payments USING btree (settlement_id) WHERE (status = 'succeeded'::text)` |
| `payments_pkey` | `CREATE UNIQUE INDEX payments_pkey ON public.payments USING btree (id)` |

#### `penalties`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `user_id` | integer | خیر | — |
| `settlement_id` | integer | خیر | — |
| `auction_id` | integer | خیر | — |
| `amount` | bigint | خیر | — |
| `rate_percent` | integer | خیر | — |
| `status` | text | خیر | `'unpaid'::text` |
| `created_at` | timestamp with time zone | خیر | `now()` |
| `paid_at` | timestamp with time zone | بله | — |
| `waived_by` | integer | بله | — |
| `waived_at` | timestamp with time zone | بله | — |
| `waive_reason` | text | بله | — |

| محدودیت | نوع | تعریف |
|---|---|---|
| `penalties_amount_check` | CHECK | `CHECK ((amount > 0))` |
| `penalties_status_check` | CHECK | `CHECK ((status = ANY (ARRAY['unpaid'::text, 'paid'::text, 'waived'::text])))` |
| `penalties_auction_id_fkey` | FOREIGN KEY | `FOREIGN KEY (auction_id) REFERENCES auctions(id)` |
| `penalties_settlement_id_fkey` | FOREIGN KEY | `FOREIGN KEY (settlement_id) REFERENCES settlements(id)` |
| `penalties_user_id_fkey` | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES users(id)` |
| `penalties_waived_by_fkey` | FOREIGN KEY | `FOREIGN KEY (waived_by) REFERENCES users(id)` |
| `penalties_amount_not_null` | n | `NOT NULL amount` |
| `penalties_auction_id_not_null` | n | `NOT NULL auction_id` |
| `penalties_created_at_not_null` | n | `NOT NULL created_at` |
| `penalties_id_not_null` | n | `NOT NULL id` |
| `penalties_rate_percent_not_null` | n | `NOT NULL rate_percent` |
| `penalties_settlement_id_not_null` | n | `NOT NULL settlement_id` |
| `penalties_status_not_null` | n | `NOT NULL status` |
| `penalties_user_id_not_null` | n | `NOT NULL user_id` |
| `penalties_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |
| `penalties_settlement_id_key` | UNIQUE | `UNIQUE (settlement_id)` |

| ایندکس | تعریف |
|---|---|
| `penalties_pkey` | `CREATE UNIQUE INDEX penalties_pkey ON public.penalties USING btree (id)` |
| `penalties_settlement_id_key` | `CREATE UNIQUE INDEX penalties_settlement_id_key ON public.penalties USING btree (settlement_id)` |
| `penalties_user_idx` | `CREATE INDEX penalties_user_idx ON public.penalties USING btree (user_id)` |

#### `permissions`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `key` | text | خیر | — |
| `group_key` | text | خیر | — |
| `description` | text | خیر | — |

| محدودیت | نوع | تعریف |
|---|---|---|
| `permissions_description_not_null` | n | `NOT NULL description` |
| `permissions_group_key_not_null` | n | `NOT NULL group_key` |
| `permissions_key_not_null` | n | `NOT NULL key` |
| `permissions_pkey` | PRIMARY KEY | `PRIMARY KEY (key)` |

| ایندکس | تعریف |
|---|---|
| `permissions_pkey` | `CREATE UNIQUE INDEX permissions_pkey ON public.permissions USING btree (key)` |

#### `role_permissions`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `role_id` | integer | خیر | — |
| `permission_key` | text | خیر | — |

| محدودیت | نوع | تعریف |
|---|---|---|
| `role_permissions_permission_key_fkey` | FOREIGN KEY | `FOREIGN KEY (permission_key) REFERENCES permissions(key) ON DELETE CASCADE` |
| `role_permissions_role_id_fkey` | FOREIGN KEY | `FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE` |
| `role_permissions_permission_key_not_null` | n | `NOT NULL permission_key` |
| `role_permissions_role_id_not_null` | n | `NOT NULL role_id` |
| `role_permissions_pkey` | PRIMARY KEY | `PRIMARY KEY (role_id, permission_key)` |

| ایندکس | تعریف |
|---|---|
| `role_permissions_pkey` | `CREATE UNIQUE INDEX role_permissions_pkey ON public.role_permissions USING btree (role_id, permission_key)` |

#### `roles`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `key` | text | خیر | — |
| `name` | text | خیر | — |
| `description` | text | خیر | `''::text` |
| `is_system` | boolean | خیر | `false` |
| `is_active` | boolean | خیر | `true` |
| `created_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `roles_key_check` | CHECK | `CHECK (((length(key) >= 2) AND (length(key) <= 30)))` |
| `roles_created_at_not_null` | n | `NOT NULL created_at` |
| `roles_description_not_null` | n | `NOT NULL description` |
| `roles_id_not_null` | n | `NOT NULL id` |
| `roles_is_active_not_null` | n | `NOT NULL is_active` |
| `roles_is_system_not_null` | n | `NOT NULL is_system` |
| `roles_key_not_null` | n | `NOT NULL key` |
| `roles_name_not_null` | n | `NOT NULL name` |
| `roles_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |
| `roles_key_key` | UNIQUE | `UNIQUE (key)` |

| ایندکس | تعریف |
|---|---|
| `roles_key_key` | `CREATE UNIQUE INDEX roles_key_key ON public.roles USING btree (key)` |
| `roles_pkey` | `CREATE UNIQUE INDEX roles_pkey ON public.roles USING btree (id)` |

#### `sessions`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | text | خیر | — |
| `user_id` | integer | خیر | — |
| `expires_at` | timestamp with time zone | خیر | — |
| `created_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `sessions_user_id_fkey` | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| `sessions_created_at_not_null` | n | `NOT NULL created_at` |
| `sessions_expires_at_not_null` | n | `NOT NULL expires_at` |
| `sessions_id_not_null` | n | `NOT NULL id` |
| `sessions_user_id_not_null` | n | `NOT NULL user_id` |
| `sessions_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |

| ایندکس | تعریف |
|---|---|
| `sessions_pkey` | `CREATE UNIQUE INDEX sessions_pkey ON public.sessions USING btree (id)` |
| `sessions_user_id_idx` | `CREATE INDEX sessions_user_id_idx ON public.sessions USING btree (user_id)` |

#### `settlements`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `auction_id` | integer | خیر | — |
| `seller_id` | integer | خیر | — |
| `winner_id` | integer | خیر | — |
| `amount` | bigint | خیر | — |
| `status` | text | خیر | — |
| `due_at` | timestamp with time zone | خیر | — |
| `created_at` | timestamp with time zone | خیر | `now()` |
| `recipient_name` | text | بله | — |
| `phone` | text | بله | — |
| `postal_code` | text | بله | — |
| `address` | text | بله | — |
| `paid_at` | timestamp with time zone | بله | — |
| `shipped_at` | timestamp with time zone | بله | — |
| `completed_at` | timestamp with time zone | بله | — |
| `round` | integer | خیر | `1` |
| `purged_at` | timestamp with time zone | بله | — |

| محدودیت | نوع | تعریف |
|---|---|---|
| `settlements_amount_check` | CHECK | `CHECK ((amount > 0))` |
| `settlements_status_check` | CHECK | `CHECK ((status = ANY (ARRAY['awaiting_payment'::text, 'paid'::text, 'shipped'::text, 'completed'::text, 'defaulted'::text])))` |
| `settlements_auction_id_fkey` | FOREIGN KEY | `FOREIGN KEY (auction_id) REFERENCES auctions(id)` |
| `settlements_seller_id_fkey` | FOREIGN KEY | `FOREIGN KEY (seller_id) REFERENCES users(id)` |
| `settlements_winner_id_fkey` | FOREIGN KEY | `FOREIGN KEY (winner_id) REFERENCES users(id)` |
| `settlements_amount_not_null` | n | `NOT NULL amount` |
| `settlements_auction_id_not_null` | n | `NOT NULL auction_id` |
| `settlements_created_at_not_null` | n | `NOT NULL created_at` |
| `settlements_due_at_not_null` | n | `NOT NULL due_at` |
| `settlements_id_not_null` | n | `NOT NULL id` |
| `settlements_round_not_null` | n | `NOT NULL round` |
| `settlements_seller_id_not_null` | n | `NOT NULL seller_id` |
| `settlements_status_not_null` | n | `NOT NULL status` |
| `settlements_winner_id_not_null` | n | `NOT NULL winner_id` |
| `settlements_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |

| ایندکس | تعریف |
|---|---|
| `settlements_auction_round_unique` | `CREATE UNIQUE INDEX settlements_auction_round_unique ON public.settlements USING btree (auction_id, round)` |
| `settlements_pkey` | `CREATE UNIQUE INDEX settlements_pkey ON public.settlements USING btree (id)` |
| `settlements_seller_idx` | `CREATE INDEX settlements_seller_idx ON public.settlements USING btree (seller_id)` |
| `settlements_winner_idx` | `CREATE INDEX settlements_winner_idx ON public.settlements USING btree (winner_id)` |

#### `ticket_images`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `message_id` | integer | خیر | — |
| `position` | integer | خیر | — |
| `content_type` | text | خیر | — |
| `data` | bytea | خیر | — |

| محدودیت | نوع | تعریف |
|---|---|---|
| `ticket_images_message_id_fkey` | FOREIGN KEY | `FOREIGN KEY (message_id) REFERENCES ticket_messages(id) ON DELETE CASCADE` |
| `ticket_images_content_type_not_null` | n | `NOT NULL content_type` |
| `ticket_images_data_not_null` | n | `NOT NULL data` |
| `ticket_images_id_not_null` | n | `NOT NULL id` |
| `ticket_images_message_id_not_null` | n | `NOT NULL message_id` |
| `ticket_images_position_not_null` | n | `NOT NULL "position"` |
| `ticket_images_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |
| `ticket_images_message_position` | UNIQUE | `UNIQUE (message_id, "position")` |

| ایندکس | تعریف |
|---|---|
| `ticket_images_message_position` | `CREATE UNIQUE INDEX ticket_images_message_position ON public.ticket_images USING btree (message_id, "position")` |
| `ticket_images_pkey` | `CREATE UNIQUE INDEX ticket_images_pkey ON public.ticket_images USING btree (id)` |

#### `ticket_messages`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `ticket_id` | integer | خیر | — |
| `author_id` | integer | خیر | — |
| `from_support` | boolean | خیر | — |
| `body` | text | خیر | — |
| `created_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `ticket_messages_author_id_fkey` | FOREIGN KEY | `FOREIGN KEY (author_id) REFERENCES users(id)` |
| `ticket_messages_ticket_id_fkey` | FOREIGN KEY | `FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE` |
| `ticket_messages_author_id_not_null` | n | `NOT NULL author_id` |
| `ticket_messages_body_not_null` | n | `NOT NULL body` |
| `ticket_messages_created_at_not_null` | n | `NOT NULL created_at` |
| `ticket_messages_from_support_not_null` | n | `NOT NULL from_support` |
| `ticket_messages_id_not_null` | n | `NOT NULL id` |
| `ticket_messages_ticket_id_not_null` | n | `NOT NULL ticket_id` |
| `ticket_messages_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |

| ایندکس | تعریف |
|---|---|
| `ticket_messages_pkey` | `CREATE UNIQUE INDEX ticket_messages_pkey ON public.ticket_messages USING btree (id)` |
| `ticket_messages_ticket_idx` | `CREATE INDEX ticket_messages_ticket_idx ON public.ticket_messages USING btree (ticket_id, id)` |

#### `tickets`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `user_id` | integer | خیر | — |
| `category` | text | خیر | — |
| `title` | text | خیر | — |
| `status` | text | خیر | `'open'::text` |
| `created_at` | timestamp with time zone | خیر | `now()` |
| `updated_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `tickets_category_check` | CHECK | `CHECK ((category = ANY (ARRAY['technical'::text, 'auction'::text, 'account'::text, 'other'::text])))` |
| `tickets_status_check` | CHECK | `CHECK ((status = ANY (ARRAY['open'::text, 'answered'::text, 'closed'::text])))` |
| `tickets_user_id_fkey` | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES users(id)` |
| `tickets_category_not_null` | n | `NOT NULL category` |
| `tickets_created_at_not_null` | n | `NOT NULL created_at` |
| `tickets_id_not_null` | n | `NOT NULL id` |
| `tickets_status_not_null` | n | `NOT NULL status` |
| `tickets_title_not_null` | n | `NOT NULL title` |
| `tickets_updated_at_not_null` | n | `NOT NULL updated_at` |
| `tickets_user_id_not_null` | n | `NOT NULL user_id` |
| `tickets_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |

| ایندکس | تعریف |
|---|---|
| `tickets_pkey` | `CREATE UNIQUE INDEX tickets_pkey ON public.tickets USING btree (id)` |
| `tickets_status_idx` | `CREATE INDEX tickets_status_idx ON public.tickets USING btree (status, updated_at)` |
| `tickets_user_idx` | `CREATE INDEX tickets_user_idx ON public.tickets USING btree (user_id)` |

#### `user_roles`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `user_id` | integer | خیر | — |
| `role_id` | integer | خیر | — |
| `assigned_by` | integer | بله | — |
| `created_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `user_roles_assigned_by_fkey` | FOREIGN KEY | `FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL` |
| `user_roles_role_id_fkey` | FOREIGN KEY | `FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE` |
| `user_roles_user_id_fkey` | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE` |
| `user_roles_created_at_not_null` | n | `NOT NULL created_at` |
| `user_roles_role_id_not_null` | n | `NOT NULL role_id` |
| `user_roles_user_id_not_null` | n | `NOT NULL user_id` |
| `user_roles_pkey` | PRIMARY KEY | `PRIMARY KEY (user_id, role_id)` |

| ایندکس | تعریف |
|---|---|
| `user_roles_pkey` | `CREATE UNIQUE INDEX user_roles_pkey ON public.user_roles USING btree (user_id, role_id)` |
| `user_roles_role_idx` | `CREATE INDEX user_roles_role_idx ON public.user_roles USING btree (role_id)` |

#### `users`

| ستون | نوع | NULL | پیش‌فرض |
|---|---|---|---|
| `id` | integer | خیر | — |
| `name` | text | خیر | — |
| `email` | text | خیر | — |
| `password_hash` | text | خیر | — |
| `role` | text | خیر | — |
| `status` | text | خیر | `'active'::text` |
| `created_at` | timestamp with time zone | خیر | `now()` |

| محدودیت | نوع | تعریف |
|---|---|---|
| `users_email_check` | CHECK | `CHECK ((email = lower(email)))` |
| `users_role_check` | CHECK | `CHECK ((role = ANY (ARRAY['buyer'::text, 'seller'::text, 'admin'::text, 'support'::text, 'moderator'::text])))` |
| `users_status_check` | CHECK | `CHECK ((status = ANY (ARRAY['active'::text, 'suspended'::text])))` |
| `users_created_at_not_null` | n | `NOT NULL created_at` |
| `users_email_not_null` | n | `NOT NULL email` |
| `users_id_not_null` | n | `NOT NULL id` |
| `users_name_not_null` | n | `NOT NULL name` |
| `users_password_hash_not_null` | n | `NOT NULL password_hash` |
| `users_role_not_null` | n | `NOT NULL role` |
| `users_status_not_null` | n | `NOT NULL status` |
| `users_pkey` | PRIMARY KEY | `PRIMARY KEY (id)` |

| ایندکس | تعریف |
|---|---|
| `users_email_unique` | `CREATE UNIQUE INDEX users_email_unique ON public.users USING btree (email)` |
| `users_pkey` | `CREATE UNIQUE INDEX users_pkey ON public.users USING btree (id)` |

<!-- schema:end -->
