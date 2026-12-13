import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { Category } from "../types";

interface CategoriesValue {
  categories: Category[];
  reload: () => void;
}

const CategoriesContext = createContext<CategoriesValue>({
  categories: [],
  reload: () => {},
});

export function CategoriesProvider({
  value,
  children,
}: {
  value: CategoriesValue;
  children: ReactNode;
}) {
  return (
    <CategoriesContext.Provider value={value}>
      {children}
    </CategoriesContext.Provider>
  );
}

export const useCategories = (): CategoriesValue =>
  useContext(CategoriesContext);
