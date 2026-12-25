import { ApiError, apiFetch } from "./client";
import type { Role, User } from "../types";

interface ServerUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  roles: Role[];
  permissions: string[];
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role: "buyer" | "seller";
}

const toUser = (user: ServerUser): User => ({
  name: user.name,
  email: user.email,
  role: user.role,
  roles: user.roles,
  permissions: user.permissions,
});

export const fetchMe = async (): Promise<User | null> => {
  try {
    const { user } = await apiFetch<{ user: ServerUser }>("/auth/me");
    return toUser(user);
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 401 || error.code === "ACCOUNT_SUSPENDED")
    ) {
      return null;
    }
    throw error;
  }
};

export const loginRequest = async (
  email: string,
  password: string,
): Promise<User> => {
  const { user } = await apiFetch<{ user: ServerUser }>("/auth/login", {
    method: "POST",
    body: { email, password },
  });
  return toUser(user);
};

export const registerRequest = async (input: RegisterInput): Promise<User> => {
  const { user } = await apiFetch<{ user: ServerUser }>("/auth/register", {
    method: "POST",
    body: input,
  });
  return toUser(user);
};

export const logoutRequest = async (): Promise<void> => {
  await apiFetch<void>("/auth/logout", { method: "POST" });
};
