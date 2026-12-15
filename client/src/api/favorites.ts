import { apiFetch } from "./client";
import type { Auction } from "../types";

export const listFavorites = async (signal?: AbortSignal) =>
  (await apiFetch<{ items: Auction[] }>("/me/favorites", { signal })).items;

export const addFavorite = (id: number) =>
  apiFetch<void>(`/me/favorites/${id}`, { method: "PUT" });

export const removeFavorite = (id: number) =>
  apiFetch<void>(`/me/favorites/${id}`, { method: "DELETE" });
