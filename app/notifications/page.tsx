"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  name: string;
  stock: number;
  low_stock_limit: number | null;
  created_at: string;
};

type Order = {
  id: string;
  status: string;
  total: number;
  created_at: string;
};

type Customer = {
  id: string;
  name: string;
  created_at: string;
};

type Notification = {
  id: string;
  title: string;
  message: string;
  category: "stock" | "orders" | "customers";
  createdAt: string;
  icon: string;
  color: string;
};

const menuItems = [
  { name: "Overview", icon: "🏠", href: "/dashboard" },
  { name: "Products", icon: "📦", href: "/products" },
  { name: "Inventory", icon: "📋", href: "/inventory" },
  { name: "Orders", icon: "🛒", href: "/orders" },
  { name: "Customers", icon: "👥", href: "/customers" },
  { name: "Analytics", icon: "📊", href: "/analytics" },
  { name: "Reports", icon: "📄", href: "/reports" },
  { name: "Notifications", icon: "🔔", href: "/notifications" },
  { name: "Settings", icon: "⚙️", href: "/settings" },
];

export default function NotificationsPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");
  const [shopName, setShopName] = useState("Smart Shop Manager");

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const [productsResult, ordersResult, customersResult, settingsResult] =
        await Promise.all([
          supabase
            .from("products")
            .select("id, name, stock, low_stock_limit, created_at"),

          supabase
            .from("orders")
            .select("id, status, total, created_at")
            .order("created_at", { ascending: false }),

          supabase
            .from("customers")
            .select("id, name, created_at")
            .order("created_at", { ascending: false }),

          supabase
            .from("shop_settings")
            .select("shop_name")
            .eq("user_id", user.id)
            .maybeSingle(),
        ]);

      if (productsResult.error) throw productsResult.error;
      if (ordersResult.error) throw ordersResult.error;
      if (customersResult.error) throw customersResult.error;

      if (settingsResult.data?.shop_name) {
        setShopName(settingsResult.data.shop_name);
      }

      const products = (productsResult.data || []) as Product[];
      const orders = (ordersResult.data || []) as Order[];
      const customers = (customersResult.data || []) as Customer[];

      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

      const alerts: Notification[] = [];

      // Low stock notifications
      products.forEach((product) => {
        const stockLimit = Number(product.low_stock_limit ?? 5);

        if (Number(product.stock) <= stockLimit) {
          alerts.push({
            id: `stock-${product.id}`,
            title: "Low Stock Alert",
            message: `${product.name} has only ${product.stock} units remaining. Restock this product.`,
            category: "stock",
            createdAt: product.created_at,
            icon: "📦",
            color: "bg-red-100 text-red-700",
          });
        }
      });

      // Pending order notifications
      orders.forEach((order) => {
        if (order.status?.toLowerCase() === "pending") {
          alerts.push({
            id: `pending-${order.id}`,
            title: "Pending Order",
            message: `Order #${order.id.slice(0, 8)} is waiting for processing.`,
            category: "orders",
            createdAt: order.created_at,
            icon: "🛒",
            color: "bg-amber-100 text-amber-700",
          });
        }
      });

      // Recently delivered orders
      orders.forEach((order) => {
        const orderDate = new Date(order.created_at).getTime();

        if (
          order.status?.toLowerCase() === "delivered" &&
          orderDate >= sevenDaysAgo
        ) {
          alerts.push({
            id: `delivered-${order.id}`,
            title: "Order Delivered",
            message: `Order #${order.id.slice(0, 8)} has been marked as delivered.`,
            category: "orders",
            createdAt: order.created_at,
            icon: "✅",
            color: "bg-green-100 text-green-700",
          });
        }
      });

      // Recently registered customers
      customers.forEach((customer) => {
        const customerDate = new Date(customer.created_at).getTime();

        if (customerDate >= sevenDaysAgo) {
          alerts.push({
            id: `customer-${customer.id}`,
            title: "New Customer",
            message: `${customer.name} was recently added to your customer list.`,
            category: "customers",
            createdAt: customer.created_at,
            icon: "👤",
            color: "bg-blue-100 text-blue-700",
          });
        }
      });

      alerts.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() -
          new Date(a.createdAt).getTime()
      );

      setNotifications(alerts);
    } catch (err: unknown) {
      console.error("Notification loading error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load notifications. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const filteredNotifications = useMemo(() => {
    if (activeFilter === "All") return notifications;

    if (activeFilter === "Stock") {
      return notifications.filter((item) => item.category === "stock");
    }

    if (activeFilter === "Orders") {
      return notifications.filter((item) => item.category === "orders");
    }

    if (activeFilter === "Customers") {
      return notifications.filter((item) => item.category === "customers");
    }

    return notifications;
  }, [activeFilter, notifications]);

  const stockCount = notifications.filter(
    (item) => item.category === "stock"
  ).length;

  const orderCount = notifications.filter(
    (item) => item.category === "orders"
  ).length;

  const customerCount = notifications.filter(
    (item) => item.category === "customers"
  ).length;

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <div className="min-h-screen bg-gray-100 md:flex">
      {/* Sidebar */}
      <aside className="w-full bg-slate-900 text-white md:fixed md:inset-y-0 md:left-0 md:w-64">
        <div className="border-b border-slate-700 px-6 py-6">
          <h1 className="text-xl font-bold">🛍️ Smart Shop</h1>
          <p className="mt-1 text-xs text-slate-400">
            Shop Management System
          </p>
        </div>

        <nav className="flex gap-1 overflow-x-auto p-3 md:flex-col">
          {menuItems.map((item) => {
            const isActive = item.href === "/notifications";

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex shrink-0 items-center gap-3 rounded-lg px-4 py-3 text-sm transition ${
                  isActive
                    ? "bg-blue-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <span>{item.icon}</span>
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden border-t border-slate-700 p-4 md:block">
          <button
            onClick={handleLogout}
            className="w-full rounded-lg px-4 py-3 text-left text-sm text-red-300 hover:bg-slate-800"
          >
            🚪 Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 p-4 sm:p-6 md:ml-64 lg:p-8">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="mb-1 text-sm text-gray-500">{shopName}</p>
            <h2 className="text-2xl font-bold text-gray-900 sm:text-3xl">
              Notifications 🔔
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Stay updated about your shop activities and alerts.
            </p>
          </div>

          <button
            onClick={loadNotifications}
            disabled={loading}
            className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "↻ Refresh"}
          </button>
        </div>

        {/* Summary Cards */}
        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-gray-500">
              Total Alerts
            </p>
            <h3 className="mt-2 text-3xl font-bold text-gray-900">
              {notifications.length}
            </h3>
            <p className="mt-2 text-xs text-gray-500">
              Current notifications
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-gray-500">
              Low Stock Alerts
            </p>
            <h3 className="mt-2 text-3xl font-bold text-red-600">
              {stockCount}
            </h3>
            <p className="mt-2 text-xs text-gray-500">
              Products need attention
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-gray-500">
              Order Alerts
            </p>
            <h3 className="mt-2 text-3xl font-bold text-amber-600">
              {orderCount}
            </h3>
            <p className="mt-2 text-xs text-gray-500">
              Pending and delivered orders
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-gray-500">
              New Customers
            </p>
            <h3 className="mt-2 text-3xl font-bold text-blue-600">
              {customerCount}
            </h3>
            <p className="mt-2 text-xs text-gray-500">
              Added in the last 7 days
            </p>
          </div>
        </div>

        {/* Notification List */}
        <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-lg font-bold text-gray-900">
                All Notifications
              </h3>
              <p className="mt-1 text-sm text-gray-500">
                {filteredNotifications.length} notifications found
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {["All", "Stock", "Orders", "Customers"].map((filter) => (
                <button
                  key={filter}
                  onClick={() => setActiveFilter(filter)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    activeFilter === filter
                      ? "bg-blue-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="py-16 text-center text-gray-500">
              <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-blue-600" />
              Loading notifications...
            </div>
          ) : error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-5 text-center">
              <p className="font-medium text-red-700">{error}</p>
              <button
                onClick={loadNotifications}
                className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Try Again
              </button>
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="py-16 text-center">
              <div className="mb-3 text-5xl">🔔</div>
              <h4 className="font-semibold text-gray-800">
                No notifications found
              </h4>
              <p className="mt-2 text-sm text-gray-500">
                There are no notifications in this category right now.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filteredNotifications.map((notification) => (
                <div
                  key={notification.id}
                  className="flex flex-col gap-3 py-5 sm:flex-row sm:items-start"
                >
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl ${notification.color}`}
                  >
                    {notification.icon}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-semibold text-gray-900">
                        {notification.title}
                      </h4>

                      <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium capitalize text-gray-600">
                        {notification.category}
                      </span>
                    </div>

                    <p className="mt-1 text-sm leading-6 text-gray-600">
                      {notification.message}
                    </p>

                    <p className="mt-2 text-xs text-gray-400">
                      {notification.createdAt
                        ? new Date(notification.createdAt).toLocaleString()
                        : "Date unavailable"}
                    </p>
                  </div>

                  <div className="flex shrink-0 gap-2">
                    {notification.category === "stock" && (
                      <Link
                        href="/inventory"
                        className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        View Inventory
                      </Link>
                    )}

                    {notification.category === "orders" && (
                      <Link
                        href="/orders"
                        className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        View Orders
                      </Link>
                    )}

                    {notification.category === "customers" && (
                      <Link
                        href="/customers"
                        className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        View Customers
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <p className="mt-5 text-center text-xs text-gray-400">
          Notifications are generated from your current shop data. They are not
          saved as read or unread.
        </p>
      </main>
    </div>
  );
}