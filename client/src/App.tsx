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
import SupportDesk from "./pages/SupportDesk";
import TicketChat from "./pages/TicketChat";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Landing from "./pages/Landing";

import SellerDashboard from "./pages/seller/SellerDashboard";
import SellerAuctions from "./pages/seller/SellerAuctions";
import NewAuction from "./pages/seller/NewAuction";
import SellerOrders from "./pages/seller/SellerOrders";
import EditAuction from "./pages/seller/EditAuction";

import AdminHome from "./pages/admin/AdminHome";
import AdminPenalties from "./pages/admin/AdminPenalties";
import AdminCategories from "./pages/admin/AdminCategories";
import AdminAudit from "./pages/admin/AdminAudit";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminImages from "./pages/admin/AdminImages";
import AdminModeration from "./pages/admin/AdminModeration";

import Penalties from "./pages/Penalties";
import PaymentGateway from "./pages/PaymentGateway";
import SettlementDetail from "./pages/SettlementDetail";
import Settlements from "./pages/Settlements";
import NotFound from "./pages/NotFound";

import useTheme from "./hooks/useTheme";
import useApi from "./hooks/useApi";
import useFavoritesState from "./hooks/useFavoritesState";
import useServerNotifications from "./hooks/useServerNotifications";

import {
  fetchMe,
  loginRequest,
  logoutRequest,
  registerRequest,
} from "./api/auth";

import { listCategories } from "./api/categories";

import type { RegisterInput } from "./api/auth";
import type { User } from "./types";

import { Loading } from "./components/ui/StatusBlocks";

export default function App() {
  const [user, setUser] = useState<User | null>(null);

  const { favorites, toggleFavorite } = useFavoritesState(user);
  const notifications = useServerNotifications(user);

  const [authReady, setAuthReady] = useState(false);

  const [dark, toggleTheme] = useTheme();

  // دریافت دسته‌بندی‌ها از API
  const categoriesApi = useApi((signal) => listCategories(signal), []);

  // دریافت وضعیت نشست کاربر از سرور
  useEffect(() => {
    let active = true;

    // کلیدهای شبیه‌سازی قدیمی دیگر استفاده نمی‌شوند
    localStorage.removeItem("user");
    localStorage.removeItem("accounts");
    localStorage.removeItem("favorites");
    localStorage.removeItem("notifications");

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

  // ورود به حساب کاربری از طریق API
  const login = async (email: string, password: string): Promise<void> => {
    const u = await loginRequest(email, password);
    setUser(u);
  };

  // ثبت‌نام از طریق API
  const register = async (input: RegisterInput): Promise<void> => {
    const u = await registerRequest(input);
    setUser(u);
  };

  // خروج از حساب کاربری
  const logout = (): void => {
    setUser(null);

    void logoutRequest().catch(() => {
      // حتی اگر درخواست خروج به سرور نرسد،
      // رابط کاربری از حساب خارج می‌شود.
    });
  };

  const themeProps = {
    dark,
    onToggleTheme: toggleTheme,
  };

  // تا زمان مشخص شدن وضعیت ورود، صفحه نمایش داده نمی‌شود
  if (!authReady) {
    return <Loading />;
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
            onLogout={logout}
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

        <Route
          path="/support"
          element={
            <RoleGuard role={["buyer", "seller"]}>
              <Support />
            </RoleGuard>
          }
        />

        <Route
          path="/support/new"
          element={
            <RoleGuard role={["buyer", "seller"]}>
              <NewTicket />
            </RoleGuard>
          }
        />

        <Route
          path="/support/:id"
          element={
            <RoleGuard role={["buyer", "seller", "support"]}>
              <TicketChat />
            </RoleGuard>
          }
        />

        <Route
          path="/desk"
          element={
            <RoleGuard role="support">
              <SupportDesk />
            </RoleGuard>
          }
        />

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
          path="/seller/edit/:id"
          element={
            <RoleGuard role="seller">
              <EditAuction />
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

        {/* مسیرهای مدیریت کاربران و گزارش فعالیت‌ها */}
        <Route
          path="/admin/users"
          element={
            <RoleGuard role="admin">
              <AdminUsers />
            </RoleGuard>
          }
        />

        <Route
          path="/admin/audit"
          element={
            <RoleGuard role="admin">
              <AdminAudit />
            </RoleGuard>
          }
        />

        {/* مسیر مدیریت تصاویر */}
        <Route
          path="/admin/images"
          element={
            <RoleGuard role="admin">
              <AdminImages />
            </RoleGuard>
          }
        />

        {/* مسیر مدیریت کلمات نظارتی */}
        <Route
          path="/admin/moderation"
          element={
            <RoleGuard role="admin">
              <AdminModeration />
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
