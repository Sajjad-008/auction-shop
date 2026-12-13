import { useEffect, useState } from "react";
import { Routes, Route } from "react-router-dom";

import Layout from "./components/layout/Layout";
import RoleGuard from "./components/auth/RoleGuard";

import Home from "./pages/Home";
import ActiveAuctions from "./pages/ActiveAuctions";
import AuctionDetail from "./pages/AuctionDetail";
import MyBids from "./pages/MyBids";
import Favorites from "./pages/Favorites";
import Notifications from "./pages/Notifications";
import SearchResults from "./pages/SearchResults";
import Support from "./pages/Support";
import NewTicket from "./pages/NewTicket";
import TicketChat from "./pages/TicketChat";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Landing from "./pages/Landing";

import SellerDashboard from "./pages/seller/SellerDashboard";
import SellerAuctions from "./pages/seller/SellerAuctions";
import NewAuction from "./pages/seller/NewAuction";
import SellerOrders from "./pages/seller/SellerOrders";

import AdminHome from "./pages/admin/AdminHome";
import AdminPenalties from "./pages/admin/AdminPenalties";
import AdminCategories from "./pages/admin/AdminCategories";

import Penalties from "./pages/Penalties";
import PaymentGateway from "./pages/PaymentGateway";
import SettlementDetail from "./pages/SettlementDetail";
import Settlements from "./pages/Settlements";
import NotFound from "./pages/NotFound";

import useTheme from "./hooks/useTheme";
import useApi from "./hooks/useApi";

import { initialNotifications } from "./data/notifications";
import { autoReplies } from "./data/ticketCategories";

import { faNum } from "./utils/ticket";

import {
  fetchMe,
  loginRequest,
  logoutRequest,
  registerRequest,
} from "./api/auth";

import { listCategories } from "./api/categories";

import type { RegisterInput } from "./api/auth";

import type {
  AppNotification,
  NewTicketInput,
  NotificationsApi,
  Ticket,
  TicketCategoryKey,
  TicketsApi,
  TicketStatus,
  User,
} from "./types";

type NewNotification = Pick<AppNotification, "type" | "title" | "text"> & {
  link?: string | null;
};

const load = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const save = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    console.warn(`ذخیره‌ی «${key}» ممکن نشد (حافظه‌ی مرورگر پر است).`);
  }
};

const msgId = () => `m${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [favorites, setFavorites] = useState<number[]>(() =>
    load<number[]>("favorites", []),
  );

  const [items, setItems] = useState<AppNotification[]>(() =>
    load<AppNotification[]>("notifications", initialNotifications),
  );

  const [ticketItems, setTicketItems] = useState<Ticket[]>(() =>
    load<Ticket[]>("tickets", []),
  );

  const [dark, toggleTheme] = useTheme();

  // دریافت دسته‌بندی‌ها از API
  const categoriesApi = useApi((signal) => listCategories(signal), []);

  useEffect(() => save("favorites", favorites), [favorites]);
  useEffect(() => save("notifications", items), [items]);
  useEffect(() => save("tickets", ticketItems), [ticketItems]);

  // دریافت وضعیت نشست کاربر از سرور
  useEffect(() => {
    let active = true;

    // کلیدهای شبیه‌سازی قدیمی دیگر استفاده نمی‌شوند
    localStorage.removeItem("user");
    localStorage.removeItem("accounts");

    fetchMe()
      .then((u) => {
        if (active) setUser(u);
      })
      .catch(() => {
        // سرور در دسترس نیست؛ به‌عنوان مهمان ادامه می‌دهیم
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const addNotification = (n: NewNotification) =>
    setItems((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        at: new Date().toISOString(),
        read: false,
        link: null,
        ...n,
      },
      ...prev,
    ]);

  const notifications: NotificationsApi = {
    items,
    unread: items.filter((x) => !x.read).length,

    markRead: (id) =>
      setItems((prev) =>
        prev.map((x) => (x.id === id ? { ...x, read: true } : x)),
      ),

    markAllRead: () =>
      setItems((prev) => prev.map((x) => ({ ...x, read: true }))),

    remove: (id) => setItems((prev) => prev.filter((x) => x.id !== id)),
  };

  const scheduleReply = (
    number: number,
    category: TicketCategoryKey | null,
  ) => {
    setTimeout(() => {
      const now = new Date().toISOString();
      const first = category !== null;

      const text = category
        ? autoReplies[category]
        : "پیام شما دریافت شد و در حال بررسی است.";

      setTicketItems((prev) =>
        prev.map(
          (t): Ticket =>
            t.number === number && t.status !== "closed"
              ? {
                  ...t,
                  status: first ? "answered" : t.status,
                  updatedAt: now,
                  messages: [
                    ...t.messages,
                    {
                      id: msgId(),
                      from: "support",
                      auto: true,
                      text,
                      images: [],
                      at: now,
                    },
                  ],
                }
              : t,
        ),
      );

      addNotification({
        type: "support",
        title: "پاسخ پشتیبانی",
        text: `برای تیکت #${faNum(number)} پیام جدیدی دارید.`,
        link: `/support/${number}`,
      });
    }, 1500);
  };

  const tickets: TicketsApi = {
    items: ticketItems,

    create: ({ category, title, message, images }: NewTicketInput) => {
      const number =
        ticketItems.reduce((m, t) => Math.max(m, t.number), 1000) + 1;

      const now = new Date().toISOString();

      const ticket: Ticket = {
        number,
        userEmail: user?.email ?? "",
        category,
        title,
        status: "open",
        createdAt: now,
        updatedAt: now,
        messages: [
          { id: msgId(), from: "user", text: message, images, at: now },
        ],
      };

      setTicketItems((prev) => [ticket, ...prev]);
      scheduleReply(number, category);

      return number;
    },

    addMessage: (number, { text, images }) => {
      const now = new Date().toISOString();

      setTicketItems((prev) =>
        prev.map(
          (t): Ticket =>
            t.number === number
              ? {
                  ...t,
                  status: "open",
                  updatedAt: now,
                  messages: [
                    ...t.messages,
                    { id: msgId(), from: "user", text, images, at: now },
                  ],
                }
              : t,
        ),
      );

      scheduleReply(number, null);
    },

    setStatus: (number: number, status: TicketStatus) =>
      setTicketItems((prev) =>
        prev.map((t) =>
          t.number === number
            ? { ...t, status, updatedAt: new Date().toISOString() }
            : t,
        ),
      ),
  };

  // ورود به حساب کاربری از طریق API
  const login = async (email: string, password: string): Promise<void> => {
    const u = await loginRequest(email, password);

    setUser(u);

    addNotification({
      type: "system",
      title: "ورود به حساب",
      text: `با ایمیل ${u.email} وارد حساب کاربری خود شدید.`,
    });
  };

  // ثبت‌نام از طریق API
  const register = async (input: RegisterInput): Promise<void> => {
    const u = await registerRequest(input);

    setUser(u);

    addNotification({
      type: "system",
      title: "حساب شما ساخته شد",
      text: `به اوج‌بها خوش آمدید. حساب ${u.email} با موفقیت ایجاد شد.`,
    });
  };

  // خروج از حساب کاربری
  const logout = (): void => {
    setUser(null);

    void logoutRequest().catch(() => {
      // حتی اگر درخواست خروج به سرور نرسد،
      // رابط کاربری از حساب خارج می‌شود.
    });
  };

  const toggleFavorite = (id: number) =>
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const themeProps = {
    dark,
    onToggleTheme: toggleTheme,
  };

  // تا زمان مشخص شدن وضعیت ورود، صفحه نمایش داده نمی‌شود
  if (!authReady) {
    return (
      <div
        role="status"
        className="flex min-h-screen items-center justify-center text-muted"
      >
        در حال بارگذاری...
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<Landing user={user} {...themeProps} />} />

      <Route
        path="/login"
        element={<Login user={user} onLogin={login} {...themeProps} />}
      />

      <Route
        path="/signup"
        element={<Signup user={user} onRegister={register} {...themeProps} />}
      />

      <Route
        element={
          <Layout
            user={user}
            favorites={favorites}
            toggleFavorite={toggleFavorite}
            notifications={notifications}
            tickets={tickets}
            onLogout={logout}
            notify={addNotification}
            categories={categoriesApi.data ?? []}
            reloadCategories={categoriesApi.reload}
            {...themeProps}
          />
        }
      >
        <Route path="/auctions" element={<Home />} />

        <Route path="/active" element={<ActiveAuctions />} />

        <Route path="/category/:key" element={<Home />} />

        <Route
          path="/my-bids"
          element={
            <RoleGuard role="buyer" guestOk>
              <MyBids />
            </RoleGuard>
          }
        />

        <Route
          path="/favorites"
          element={
            <RoleGuard role="buyer" guestOk>
              <Favorites />
            </RoleGuard>
          }
        />

        <Route path="/notifications" element={<Notifications />} />

        <Route path="/search" element={<SearchResults />} />

        <Route path="/support" element={<Support />} />

        <Route path="/support/new" element={<NewTicket />} />

        <Route path="/support/:number" element={<TicketChat />} />

        <Route path="/auction/:id" element={<AuctionDetail />} />

        <Route
          path="/seller"
          element={
            <RoleGuard role="seller">
              <SellerDashboard />
            </RoleGuard>
          }
        />

        <Route
          path="/seller/auctions"
          element={
            <RoleGuard role="seller">
              <SellerAuctions />
            </RoleGuard>
          }
        />

        <Route
          path="/seller/new"
          element={
            <RoleGuard role="seller">
              <NewAuction />
            </RoleGuard>
          }
        />

        <Route
          path="/settlements"
          element={
            <RoleGuard role="buyer">
              <Settlements />
            </RoleGuard>
          }
        />

        <Route
          path="/settlements/:id"
          element={
            <RoleGuard role="buyer">
              <SettlementDetail />
            </RoleGuard>
          }
        />

        <Route
          path="/pay/:ref"
          element={
            <RoleGuard role="buyer">
              <PaymentGateway />
            </RoleGuard>
          }
        />

        <Route
          path="/seller/orders"
          element={
            <RoleGuard role="seller">
              <SellerOrders />
            </RoleGuard>
          }
        />

        {/* صفحات جریمه‌ها */}
        <Route
          path="/penalties"
          element={
            <RoleGuard role="buyer">
              <Penalties />
            </RoleGuard>
          }
        />

        {/* مسیر اختصاصی مدیریت دسته‌بندی‌ها */}
        <Route
          path="/admin/categories"
          element={
            <RoleGuard role="admin">
              <AdminCategories />
            </RoleGuard>
          }
        />

        {/* مسیر اختصاصی مدیریت جریمه‌ها */}
        <Route
          path="/admin/penalties"
          element={
            <RoleGuard role="admin">
              <AdminPenalties />
            </RoleGuard>
          }
        />

        {/* مسیر عمومی مدیر */}
        <Route
          path="/admin/*"
          element={
            <RoleGuard role="admin">
              <AdminHome />
            </RoleGuard>
          }
        />
      </Route>

      <Route path="*" element={<NotFound user={user} {...themeProps} />} />
    </Routes>
  );
}
