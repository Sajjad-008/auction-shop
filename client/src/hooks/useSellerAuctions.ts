import { useState } from "react";
import { deleteAuction, listMyAuctions } from "../api/auctions";
import { ApiError } from "../api/client";
import useApi from "./useApi";

export default function useSellerAuctions() {
  const state = useApi((signal) => listMyAuctions(signal), []);
  const [deleteError, setDeleteError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const remove = async (id: number) => {
    setDeleteError("");
    setDeletingId(id);

    try {
      await deleteAuction(id);
    } catch (error) {
      setDeleteError(
        error instanceof ApiError ? error.message : "حذف مزایده انجام نشد.",
      );
    } finally {
      setDeletingId(null);
    }

    state.reload();
  };

  return { ...state, remove, deleteError, deletingId };
}
