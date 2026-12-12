import { useState } from "react";
import { deleteAuction, listMyAuctions } from "../api/auctions";
import { ApiError } from "../api/client";
import useApi from "./useApi";

export default function useSellerAuctions() {
  const state = useApi((signal) => listMyAuctions(signal), []);
  const [deleteError, setDeleteError] = useState("");

  const remove = async (id: number) => {
    setDeleteError("");
    try {
      await deleteAuction(id);
    } catch (error) {
      setDeleteError(
        error instanceof ApiError ? error.message : "حذف مزایده انجام نشد.",
      );
    }
    state.reload();
  };

  return { ...state, remove, deleteError };
}
