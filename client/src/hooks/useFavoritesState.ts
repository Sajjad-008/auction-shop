import { useCallback, useEffect, useRef, useState } from "react";
import { addFavorite, listFavorites, removeFavorite } from "../api/favorites";
import { can } from "../utils/access";
import type { User } from "../types";

export default function useFavoritesState(user: User | null) {
  const [ids, setIds] = useState<number[]>([]);
  const latest = useRef(ids);
  latest.current = ids;
  const eligible = can(user, "favorites.manage");

  useEffect(() => {
    if (!eligible) {
      setIds([]);
      return;
    }
    const controller = new AbortController();
    listFavorites(controller.signal)
      .then((items) => setIds(items.map((item) => item.id)))
      .catch(() => {});
    return () => controller.abort();
  }, [user?.email, eligible]);

  const toggleFavorite = useCallback(
    async (id: number): Promise<void> => {
      if (!eligible) return;
      const had = latest.current.includes(id);
      setIds((current) =>
        had ? current.filter((x) => x !== id) : [...current, id],
      );
      try {
        if (had) await removeFavorite(id);
        else await addFavorite(id);
      } catch {
        setIds((current) =>
          had ? [...current, id] : current.filter((x) => x !== id),
        );
      }
    },
    [eligible],
  );

  return { favorites: ids, toggleFavorite };
}
