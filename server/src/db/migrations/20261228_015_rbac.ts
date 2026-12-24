import { sql } from "kysely";
import type { Kysely } from "kysely";

// مهاجرت‌ها «منجمد» هستند و کد برنامه را import نمی‌کنند؛ آزمون rbac.test.ts یکسان بودن این داده با catalog.ts را می‌سنجد
const permissions: [string, string, string][] = [
  ["bids.place", "buyer", "ثبت پیشنهاد در مزایده‌ها"],
  ["bids.view_own", "buyer", "مشاهده‌ی پیشنهادهای خود"],
  ["favorites.manage", "buyer", "مدیریت علاقه‌مندی‌ها"],
  ["purchases.manage", "buyer", "مدیریت خریدها (نشانی، پرداخت، تأیید دریافت)"],
  ["penalties.view_own", "buyer", "مشاهده‌ی جریمه‌های خود"],
  ["penalties.pay_own", "buyer", "پرداخت جریمه‌های خود"],
  ["auctions.create", "seller", "ساخت مزایده"],
  ["auctions.view_own", "seller", "مشاهده‌ی مزایده‌های خود"],
  ["auctions.update_own", "seller", "ویرایش مزایده و تصویرهای خود"],
  ["auctions.delete_own", "seller", "حذف مزایده‌ی خود"],
  ["sales.manage", "seller", "مدیریت فروش‌ها و ثبت ارسال کالا"],
  ["tickets.create", "support", "ثبت تیکت پشتیبانی"],
  ["tickets.view_own", "support", "مشاهده‌ی تیکت‌های خود"],
  ["tickets.answer", "support", "پاسخ به تیکت‌ها و مشاهده‌ی همه‌ی تیکت‌ها"],
  ["auctions.review", "moderation", "بررسی و تأیید یا رد مزایده‌ها"],
  ["auctions.remove", "moderation", "برداشتن مزایده‌ی منتشرشده"],
  ["images.review", "moderation", "بررسی تصویرهای مزایده‌ها"],
  ["terms.manage", "moderation", "مدیریت عبارت‌های ممنوع"],
  ["dashboard.view", "admin", "مشاهده‌ی داشبورد مدیریتی"],
  ["users.view", "admin", "مشاهده‌ی کاربران"],
  ["users.suspend", "admin", "مسدود کردن کاربر"],
  ["users.activate", "admin", "فعال‌سازی کاربر مسدود"],
  ["roles.view", "admin", "مشاهده‌ی نقش‌ها و مجوزها"],
  ["roles.create", "admin", "ساخت نقش"],
  ["roles.update", "admin", "ویرایش نقش و مجوزهای آن"],
  ["roles.delete", "admin", "حذف نقش"],
  ["roles.assign", "admin", "اختصاص و لغو نقش کاربران"],
  ["penalties.view_all", "admin", "مشاهده‌ی همه‌ی جریمه‌ها"],
  ["penalties.waive", "admin", "بخشودن جریمه"],
  ["orders.view_all", "admin", "مشاهده‌ی همه‌ی سفارش‌ها"],
  ["categories.manage", "admin", "مدیریت دسته‌بندی‌ها"],
  ["audit.view", "admin", "مشاهده‌ی گزارش ممیزی"],
];

const adminKeys = permissions
  .filter(([, group]) => group === "moderation" || group === "admin")
  .map(([key]) => key);

const roles: {
  key: string;
  name: string;
  description: string;
  permissions: string[];
}[] = [
  {
    key: "buyer",
    name: "خریدار",
    description: "در مزایده‌ها پیشنهاد می‌دهد و خریدهای خود را تکمیل می‌کند.",
    permissions: [
      "bids.place",
      "bids.view_own",
      "favorites.manage",
      "purchases.manage",
      "penalties.view_own",
      "penalties.pay_own",
      "tickets.create",
      "tickets.view_own",
    ],
  },
  {
    key: "seller",
    name: "فروشنده",
    description:
      "مزایده می‌سازد، آن را مدیریت می‌کند و کالای فروخته‌شده را ارسال می‌کند.",
    permissions: [
      "auctions.create",
      "auctions.view_own",
      "auctions.update_own",
      "auctions.delete_own",
      "sales.manage",
      "favorites.manage",
      "tickets.create",
      "tickets.view_own",
    ],
  },
  {
    key: "support",
    name: "پشتیبان",
    description: "به تیکت‌های پشتیبانی کاربران پاسخ می‌دهد.",
    permissions: ["tickets.answer"],
  },
  {
    key: "moderator",
    name: "مدیر محتوا",
    description: "مزایده‌ها، تصویرها و عبارت‌های ممنوع را بررسی می‌کند.",
    permissions: [
      "auctions.review",
      "auctions.remove",
      "images.review",
      "terms.manage",
      "dashboard.view",
    ],
  },
  {
    key: "admin",
    name: "مدیر سامانه",
    description:
      "کاربران، نقش‌ها، دسته‌بندی‌ها و جریمه‌ها را مدیریت می‌کند و بر کل سامانه نظارت دارد.",
    permissions: adminKeys,
  },
];

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table permissions (
      key text primary key,
      group_key text not null,
      description text not null
    )
  `.execute(db);

  await sql`
    create table roles (
      id integer generated always as identity primary key,
      key text not null unique check (length(key) between 2 and 30),
      name text not null,
      description text not null default '',
      is_system boolean not null default false,
      is_active boolean not null default true,
      created_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create table role_permissions (
      role_id integer not null references roles(id) on delete cascade,
      permission_key text not null references permissions(key) on delete cascade,
      primary key (role_id, permission_key)
    )
  `.execute(db);

  await sql`
    create table user_roles (
      user_id integer not null references users(id) on delete cascade,
      role_id integer not null references roles(id) on delete cascade,
      assigned_by integer references users(id) on delete set null,
      created_at timestamptz not null default now(),
      primary key (user_id, role_id)
    )
  `.execute(db);
  await sql`create index user_roles_role_idx on user_roles (role_id)`.execute(
    db,
  );

  for (const [key, group, description] of permissions) {
    await sql`insert into permissions (key, group_key, description) values (${key}, ${group}, ${description})`.execute(
      db,
    );
  }

  for (const role of roles) {
    const inserted = await sql<{ id: number }>`
      insert into roles (key, name, description, is_system)
      values (${role.key}, ${role.name}, ${role.description}, true)
      returning id
    `.execute(db);
    const roleId = inserted.rows[0].id;
    for (const permission of role.permissions) {
      await sql`insert into role_permissions (role_id, permission_key) values (${roleId}, ${permission})`.execute(
        db,
      );
    }
  }

  // ستون users.role از این پس «نقش هنگام ثبت‌نام» است؛ دسترسی از user_roles می‌آید
  await sql`alter table users drop constraint if exists users_role_check`.execute(
    db,
  );
  await sql`
    alter table users add constraint users_role_check
    check (role in ('buyer', 'seller', 'admin', 'support', 'moderator'))
  `.execute(db);

  // کاربران موجود
  await sql`
    insert into user_roles (user_id, role_id)
    select u.id, r.id from users u join roles r on r.key = u.role
    on conflict do nothing
  `.execute(db);

  // کاربر تازه (از API، اسکریپت یا تست) همیشه نقش ثبت‌نامش را در user_roles می‌گیرد
  await sql`
    create function assign_signup_role() returns trigger as $$
    begin
      insert into user_roles (user_id, role_id)
      select new.id, r.id from roles r where r.key = new.role
      on conflict do nothing;
      return new;
    end;
    $$ language plpgsql
  `.execute(db);
  await sql`
    create trigger users_assign_signup_role after insert on users
    for each row execute function assign_signup_role()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop trigger if exists users_assign_signup_role on users`.execute(
    db,
  );
  await sql`drop function if exists assign_signup_role()`.execute(db);
  await sql`update users set role = 'support' where role = 'moderator'`.execute(
    db,
  );
  await sql`alter table users drop constraint if exists users_role_check`.execute(
    db,
  );
  await sql`alter table users add constraint users_role_check check (role in ('buyer', 'seller', 'admin', 'support'))`.execute(
    db,
  );
  await sql`drop table user_roles`.execute(db);
  await sql`drop table role_permissions`.execute(db);
  await sql`drop table roles`.execute(db);
  await sql`drop table permissions`.execute(db);
}
