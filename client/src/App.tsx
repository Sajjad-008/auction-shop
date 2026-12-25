import { useEffect, useState } from "react";
import { Navigate, Routes, Route } from "react-router-dom";

import Layout from "./components/layout/Layout";
import PermissionGuard from "./components/auth/PermissionGuard";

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
import BuyerDashboard from "./pages/BuyerDashboard";

import SellerDashboard from "./pages/seller/SellerDashboard";
import SellerAuctions from "./pages/seller/SellerAuctions";
import NewAuction from "./pages/seller/NewAuction";
import SellerOrders from "./pages/seller/SellerOrders";
import EditAuction from "./pages/seller/EditAuction";

import AdminHome from "./pages/admin/AdminHome";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminOrders from "./pages/admin/AdminOrders";
import AdminPenalties from "./pages/admin/AdminPenalties";
import AdminCategories from "./pages/admin/AdminCategories";
import AdminAudit from "./pages/admin/AdminAudit";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminRoles from "./pages/admin/AdminRoles";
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
            <PermissionGuard permission="bids.view_own" guestOk>
              <MyBids />
            </PermissionGuard>
          }
        />

        <Route
          path="/favorites"
          element={
            <PermissionGuard permission="favorites.manage" guestOk>
              <Favorites />
            </PermissionGuard>
          }
        />

        <Route path="/notifications" element={<Notifications />} />

        <Route path="/search" element={<SearchResults />} />

        <Route
          path="/support"
          element={
            <PermissionGuard permission="tickets.view_own">
              <Support />
            </PermissionGuard>
          }
        />

        <Route
          path="/support/new"
          element={
            <PermissionGuard permission="tickets.create">
              <NewTicket />
            </PermissionGuard>
          }
        />

        <Route
          path="/support/:id"
          element={
            <PermissionGuard
              permission={["tickets.view_own", "tickets.answer"]}
            >
              <TicketChat />
            </PermissionGuard>
          }
        />

        <Route
          path="/desk"
          element={
            <PermissionGuard permission="tickets.answer">
              <SupportDesk />
            </PermissionGuard>
          }
        />

        <Route path="/auction/:id" element={<AuctionDetail />} />

        <Route
          path="/me"
          element={
            <PermissionGuard permission="bids.view_own">
              <BuyerDashboard />
            </PermissionGuard>
          }
        />

        <Route
          path="/seller"
          element={
            <PermissionGuard permission="auctions.view_own">
              <SellerDashboard />
            </PermissionGuard>
          }
        />

        <Route
          path="/seller/auctions"
          element={
            <PermissionGuard permission="auctions.view_own">
              <SellerAuctions />
            </PermissionGuard>
          }
        />

        <Route
          path="/seller/new"
          element={
            <PermissionGuard permission="auctions.create">
              <NewAuction />
            </PermissionGuard>
          }
        />

        <Route
          path="/seller/edit/:id"
          element={
            <PermissionGuard permission="auctions.update_own">
              <EditAuction />
            </PermissionGuard>
          }
        />

        <Route
          path="/settlements"
          element={
            <PermissionGuard permission="purchases.manage">
              <Settlements />
            </PermissionGuard>
          }
        />

        <Route
          path="/settlements/:id"
          element={
            <PermissionGuard permission="purchases.manage">
              <SettlementDetail />
            </PermissionGuard>
          }
        />

        <Route
          path="/pay/:ref"
          element={
            <PermissionGuard
              permission={["purchases.manage", "penalties.pay_own"]}
            >
              <PaymentGateway />
            </PermissionGuard>
          }
        />

        <Route
          path="/seller/orders"
          element={
            <PermissionGuard permission="sales.manage">
              <SellerOrders />
            </PermissionGuard>
          }
        />

        <Route
          path="/penalties"
          element={
            <PermissionGuard permission="penalties.view_own">
              <Penalties />
            </PermissionGuard>
          }
        />

        <Route
          path="/admin"
          element={
            <PermissionGuard permission="dashboard.view">
              <AdminDashboard />
            </PermissionGuard>
          }
        />

        <Route
          path="/admin/review"
          element={
            <PermissionGuard permission="auctions.review">
              <AdminHome />
            </PermissionGuard>
          }
        />

        <Route
          path="/admin/orders"
          element={
            <PermissionGuard permission="orders.view_all">
              <AdminOrders />
            </PermissionGuard>
          }
        />

        <Route
          path="/admin/categories"
          element={
            <PermissionGuard permission="categories.manage">
              <AdminCategories />
            </PermissionGuard>
          }
        />

        <Route
          path="/admin/penalties"
          element={
            <PermissionGuard permission="penalties.view_all">
              <AdminPenalties />
            </PermissionGuard>
          }
        />

        <Route
          path="/admin/roles"
          element={
            <PermissionGuard permission="roles.view">
              <AdminRoles />
            </PermissionGuard>
          }
        />

        <Route
          path="/admin/users"
          element={
            <PermissionGuard permission="users.view">
              <AdminUsers />
            </PermissionGuard>
          }
        />

        <Route
          path="/admin/audit"
          element={
            <PermissionGuard permission="audit.view">
              <AdminAudit />
            </PermissionGuard>
          }
        />

        <Route
          path="/admin/images"
          element={
            <PermissionGuard permission="images.review">
              <AdminImages />
            </PermissionGuard>
          }
        />

        <Route
          path="/admin/moderation"
          element={
            <PermissionGuard permission="terms.manage">
              <AdminModeration />
            </PermissionGuard>
          }
        />

        <Route
          path="/admin/*"
          element={
            <PermissionGuard permission="dashboard.view">
              <Navigate to="/admin" replace />
            </PermissionGuard>
          }
        />
      </Route>

      <Route path="*" element={<NotFound user={user} {...themeProps} />} />
    </Routes>
  );
}
