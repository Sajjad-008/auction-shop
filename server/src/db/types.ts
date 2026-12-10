import type { Generated, Selectable } from "kysely";

export type Role = "buyer" | "seller" | "admin";
export type UserStatus = "active" | "suspended";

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

export interface Database {
  users: UsersTable;
  sessions: SessionsTable;
}

export type UserRow = Selectable<UsersTable>;
