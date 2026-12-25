import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import type { AppContext, User } from "../types";

export function renderWithContext(
  ui: ReactElement,
  user: User | null,
  extra: Partial<AppContext> = {},
  route = "/",
) {
  const context: AppContext = {
    user,
    favorites: [],
    toggleFavorite: () => {},
    notifications: {
      items: [],
      unread: 0,
      markRead: () => {},
      markAllRead: () => {},
      remove: () => {},
    },
    ...extra,
  };

  return render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route element={<Outlet context={context} />}>
          <Route path="*" element={ui} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}
