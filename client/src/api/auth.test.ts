import { describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "./client";
import { fetchMe, loginRequest, logoutRequest, registerRequest } from "./auth";

vi.mock("./client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./client")>();
  return { ...actual, apiFetch: vi.fn() };
});

const serverUser = {
  id: 7,
  name: "علی رضایی",
  email: "ali@example.com",
  role: "buyer" as const,
};

describe("fetchMe", () => {
  it("returns the user without the server id", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ user: serverUser });
    await expect(fetchMe()).resolves.toEqual({
      name: "علی رضایی",
      email: "ali@example.com",
      role: "buyer",
    });
  });

  it("returns null when nobody is logged in", async () => {
    vi.mocked(apiFetch).mockRejectedValue(
      new ApiError(401, "UNAUTHENTICATED", "x"),
    );
    await expect(fetchMe()).resolves.toBeNull();
  });

  it("returns null for a suspended account", async () => {
    vi.mocked(apiFetch).mockRejectedValue(
      new ApiError(403, "ACCOUNT_SUSPENDED", "x"),
    );
    await expect(fetchMe()).resolves.toBeNull();
  });

  it("rethrows other errors such as an unreachable server", async () => {
    vi.mocked(apiFetch).mockRejectedValue(
      new ApiError(0, "NETWORK_ERROR", "x"),
    );
    await expect(fetchMe()).rejects.toMatchObject({ code: "NETWORK_ERROR" });
  });
});

describe("loginRequest", () => {
  it("posts the credentials and returns the user", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ user: serverUser });
    const user = await loginRequest("ali@example.com", "password-123");
    expect(apiFetch).toHaveBeenCalledWith("/auth/login", {
      method: "POST",
      body: { email: "ali@example.com", password: "password-123" },
    });
    expect(user).toEqual({
      name: "علی رضایی",
      email: "ali@example.com",
      role: "buyer",
    });
  });
});

describe("registerRequest", () => {
  it("posts the form and returns the user", async () => {
    vi.mocked(apiFetch).mockResolvedValue({
      user: { ...serverUser, role: "seller" },
    });
    const input = {
      name: "علی رضایی",
      email: "ali@example.com",
      password: "password-123",
      role: "seller" as const,
    };
    const user = await registerRequest(input);
    expect(apiFetch).toHaveBeenCalledWith("/auth/register", {
      method: "POST",
      body: input,
    });
    expect(user.role).toBe("seller");
  });
});

describe("logoutRequest", () => {
  it("posts to the logout endpoint", async () => {
    vi.mocked(apiFetch).mockResolvedValue(undefined);
    await logoutRequest();
    expect(apiFetch).toHaveBeenCalledWith("/auth/logout", { method: "POST" });
  });
});
