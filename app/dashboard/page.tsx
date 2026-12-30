"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Order = {
  id: string;
  total: number;
  status: string;
  created_at: string;
  customers?: {
    name: string;
  } | null;
};

type Product = {
  id: string;
  name: string;
  price: number;
  stock: number;
  low_stock_limit: number;
};

type MonthlySale = {
  label: string;
  revenue: number;
};

const menuItems = [
  { name: "Overview", icon: "🏠", href: "/dashboard" },
  { name: "Products", icon: "📦", href: "/products" },
  { name: "Inventory", icon: "📊", href: "/inventory" },
  { name: "Orders", icon: "🛒", href: "/orders" },
  { name: "Customers", icon: "👥", href: "/customers" },
  { name: "Analytics", icon: "📈", href: "/analytics" },
  { name: "Reports", icon: "📄", href: "/reports" },
  { name: "Notifications", icon: "🔔", href: "/notifications" },
  { name: "Search", icon: "🔎", href: "/search" },
  { name: "Settings", icon: "⚙️", href: "/settings" },
];

export default function DashboardPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [userEmail, setUserEmail] = useState("");

  const [shopName, setShopName] = useState("My Shop");
  const [shopPhone, setShopPhone] = useState("");
  const [shopAddress, setShopAddress] = useState("");
  const [currency, setCurrency] = useState("INR");

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customerCount, setCustomerCount] = useState(0);
  const [monthlySales, setMonthlySales] = useState<MonthlySale[]>([]);

  const [totalRevenue, setTotalRevenue] = useState(0);
  const [totalStock, setTotalStock] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  const formatMoney = (amount: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatDate = (date: string) => {
    if (!mounted) return "—";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const loadDashboard = useCallback(async () => {
    setLoading(true);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    setUserEmail(user.email || "");

    // Load shop settings
    const { data: settings } = await supabase
      .from("shop_settings")
      .select("shop_name, phone, address, currency")
      .eq("user_id", user.id)
      .maybeSingle();

    if (settings) {
      setShopName(settings.shop_name || "My Shop");
      setShopPhone(settings.phone || "");
      setShopAddress(settings.address || "");
      setCurrency(settings.currency || "INR");
    }

    // Load orders
    const { data: orderData, error: orderError } = await supabase
      .from("orders")
      .select("id, total, status, created_at, customers(name)")
      .order("created_at", { ascending: false });

    if (orderError) {
      console.error("Orders loading error:", orderError.message);
    }

    const allOrders = (orderData || []) as unknown as Order[];
    setOrders(allOrders);

    // Calculate delivered revenue
    const deliveredOrders = allOrders.filter(
      (order) => order.status?.toLowerCase() === "delivered"
    );

    const revenue = deliveredOrders.reduce(
      (sum, order) => sum + Number(order.total || 0),
      0
    );

    setTotalRevenue(revenue);

    // Calculate monthly sales for the last six months
    const now = new Date();

    const lastSixMonths = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - 5 + index,
        1
      );

      return {
        year: date.getFullYear(),
        month: date.getMonth(),
        label: date.toLocaleDateString("en-IN", {
          month: "short",
        }),
      };
    });

    const salesData = lastSixMonths.map((month) => {
      const monthRevenue = deliveredOrders
        .filter((order) => {
          const orderDate = new Date(order.created_at);

          return (
            orderDate.getFullYear() === month.year &&
            orderDate.getMonth() === month.month
          );
        })
        .reduce((sum, order) => sum + Number(order.total || 0), 0);

      return {
        label: month.label,
        revenue: monthRevenue,
      };
    });

    setMonthlySales(salesData);

    // Load products
    const { data: productData, error: productError } = await supabase
      .from("products")
      .select("id, name, price, stock, low_stock_limit")
      .order("created_at", { ascending: false });

    if (productError) {
      console.error("Products loading error:", productError.message);
    }

    const allProducts = (productData || []) as Product[];
    setProducts(allProducts);

    const stock = allProducts.reduce(
      (sum, product) => sum + Number(product.stock || 0),
      0
    );

    setTotalStock(stock);

    const lowStockProducts = allProducts.filter(
      (product) =>
        Number(product.stock) <= Number(product.low_stock_limit)
    );

    setLowStockCount(lowStockProducts.length);

    // Load customers
    const { data: customerData, error: customerError } = await supabase
      .from("customers")
      .select("id");

    if (customerError) {
      console.error("Customers loading error:", customerError.message);
    }

    setCustomerCount(customerData?.length || 0);

    setLoading(false);
  }, [router, supabase]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace("/login");
  };

  const maxMonthlyRevenue = Math.max(
    ...monthlySales.map((month) => month.revenue),
    0
  );

  const lowStockProducts = products
    .filter(
      (product) =>
        Number(product.stock) <= Number(product.low_stock_limit)
    )
    .slice(0, 5);

  const recentOrders = orders.slice(0, 5);
  const pendingOrderCount = orders.filter(
  (order) => order.status?.toLowerCase() === "pending"
  ).length;

const notificationCount = lowStockCount + pendingOrderCount;
  const recentActivity = orders.slice(0, 5);

  const stats = [
    {
      title: "Total Products",
      value: products.length,
      icon: "📦",
      color: "bg-blue-100",
      link: "/products",
    },
    {
      title: "Total Orders",
      value: orders.length,
      icon: "🛒",
      color: "bg-purple-100",
      link: "/orders",
    },
    {
      title: "Total Customers",
      value: customerCount,
      icon: "👥",
      color: "bg-green-100",
      link: "/customers",
    },
    {
      title: "Total Revenue",
      value: formatMoney(totalRevenue),
      icon: "💰",
      color: "bg-yellow-100",
      link: "/analytics",
    },
  ];

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent mx-auto mb-4"></div>
          <p className="text-gray-600 font-medium">
            Loading your dashboard...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 flex">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-white min-h-screen hidden md:flex flex-col">
        <div className="p-6 border-b border-slate-700">
          <h1 className="text-2xl font-bold">Smart Shop</h1>
          <p className="text-sm text-slate-400 mt-1">
            Manager Dashboard
          </p>
        </div>

        <nav className="flex-1 p-4 space-y-2">
          {menuItems.map((item) => (
            <Link
              key={item.name}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg transition ${
                item.name === "Overview"
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <span>{item.icon}</span>
              <span className="font-medium">{item.name}</span>
            </Link>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-700">
          <button
            onClick={handleLogout}
            className="w-full text-left px-4 py-3 rounded-lg text-red-300 hover:bg-slate-800 transition"
          >
            🚪 Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        {/* Header */}
        <header className="bg-white shadow-sm px-5 md:px-8 py-5 flex flex-wrap justify-between items-center gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">
              Dashboard Overview
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Welcome back to your shop management system.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
  href="/notifications"
  aria-label={`Notifications: ${notificationCount} alerts`}
  className="relative flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-xl hover:bg-gray-200"
>
  🔔

  {notificationCount > 0 && (
    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">
      {notificationCount > 99 ? "99+" : notificationCount}
    </span>
  )}
</Link>
            <span className="hidden sm:block text-sm text-gray-600">
              {userEmail}
            </span>

            <button
              onClick={handleLogout}
              className="md:hidden bg-red-50 text-red-600 px-3 py-2 rounded-lg text-sm font-semibold"
            >
              Logout
            </button>

            <button
              onClick={loadDashboard}
              className="bg-blue-50 text-blue-700 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-blue-100"
            >
              ↻ Refresh
            </button>
          </div>
        </header>

        <div className="p-5 md:p-8 space-y-8">
          {/* Shop Profile */}
          <section className="bg-white rounded-2xl shadow-sm p-6">
            <div className="flex flex-wrap justify-between items-start gap-4">
              <div>
                <p className="text-sm text-gray-500 mb-1">
                  Your Shop
                </p>
                <h3 className="text-2xl font-bold text-gray-800">
                  {shopName}
                </h3>

                {shopPhone && (
                  <p className="text-sm text-gray-600 mt-2">
                    📞 {shopPhone}
                  </p>
                )}

                {shopAddress && (
                  <p className="text-sm text-gray-600 mt-1">
                    📍 {shopAddress}
                  </p>
                )}
              </div>

              <Link
                href="/settings"
                className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm font-semibold"
              >
                Edit Shop Profile
              </Link>
            </div>
          </section>

          {/* Statistics */}
          <section>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              {stats.map((stat) => (
                <Link
                  href={stat.link}
                  key={stat.title}
                  className="bg-white rounded-2xl shadow-sm p-6 hover:shadow-md transition"
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="text-sm text-gray-500">
                        {stat.title}
                      </p>
                      <h3 className="text-2xl font-bold text-gray-800 mt-2">
                        {stat.value}
                      </h3>
                    </div>

                    <div
                      className={`${stat.color} w-12 h-12 rounded-xl flex items-center justify-center text-2xl`}
                    >
                      {stat.icon}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* Inventory Summary */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl shadow-sm p-6">
              <p className="text-sm text-gray-500">
                Available Stock
              </p>
              <h3 className="text-3xl font-bold text-gray-800 mt-2">
                {totalStock}
              </h3>
              <p className="text-sm text-gray-500 mt-2">
                Total units currently in inventory
              </p>
            </div>

            <div className="bg-white rounded-2xl shadow-sm p-6">
              <p className="text-sm text-gray-500">
                Low Stock Products
              </p>
              <h3 className="text-3xl font-bold text-red-600 mt-2">
                {lowStockCount}
              </h3>
              <p className="text-sm text-gray-500 mt-2">
                Products that need restocking
              </p>
            </div>
          </section>

          {/* Monthly Sales Chart */}
          <section className="bg-white rounded-2xl shadow-sm p-6">
            <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
              <div>
                <h3 className="text-xl font-bold text-gray-800">
                  Monthly Sales Performance
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  Delivered-order revenue over the last six months
                </p>
              </div>

              <Link
                href="/analytics"
                className="text-blue-600 hover:text-blue-800 text-sm font-semibold"
              >
                View Analytics →
              </Link>
            </div>

            {monthlySales.length > 0 ? (
              <>
                <div className="flex items-end justify-around gap-3 h-64 border-b border-gray-200 pb-2">
                  {monthlySales.map((month, index) => {
                    const barHeight =
                      maxMonthlyRevenue > 0
                        ? (month.revenue / maxMonthlyRevenue) * 100
                        : 0;

                    return (
                      <div
                        key={`${month.label}-${index}`}
                        className="flex-1 flex flex-col items-center justify-end h-full gap-2"
                      >
                        <span className="text-xs font-semibold text-gray-600">
                          {month.revenue > 0
                            ? formatMoney(month.revenue)
                            : "—"}
                        </span>

                        <div className="w-full max-w-12 h-44 flex items-end">
                          <div
                            className="w-full rounded-t-lg bg-blue-600 hover:bg-blue-700 transition-all duration-500"
                            style={{
                              height:
                                month.revenue > 0
                                  ? `${Math.max(barHeight, 4)}%`
                                  : "3px",
                            }}
                            title={`${month.label}: ${formatMoney(
                              month.revenue
                            )}`}
                          />
                        </div>

                        <span className="text-sm font-medium text-gray-600">
                          {month.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-5 flex items-center gap-2 text-sm text-gray-500">
                  <span className="w-3 h-3 rounded-sm bg-blue-600"></span>
                  Delivered-order revenue
                </div>
              </>
            ) : (
              <p className="text-gray-500 text-center py-12">
                Sales information is not available yet.
              </p>
            )}
          </section>

          {/* Recent Orders and Low Stock */}
          <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Recent Orders */}
            <div className="bg-white rounded-2xl shadow-sm p-6">
              <div className="flex justify-between items-center mb-5">
                <h3 className="text-lg font-bold text-gray-800">
                  Recent Orders
                </h3>

                <Link
                  href="/orders"
                  className="text-blue-600 text-sm font-semibold"
                >
                  View All →
                </Link>
              </div>

              {recentOrders.length === 0 ? (
                <p className="text-gray-500 text-center py-8">
                  No orders available yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-gray-500 border-b">
                        <th className="py-3 pr-3">Order</th>
                        <th className="py-3 pr-3">Customer</th>
                        <th className="py-3 pr-3">Amount</th>
                        <th className="py-3">Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {recentOrders.map((order) => (
                        <tr
                          key={order.id}
                          className="border-b last:border-0"
                        >
                          <td className="py-3 pr-3 font-medium text-gray-700">
                            #{order.id.slice(0, 6)}
                          </td>

                          <td className="py-3 pr-3 text-gray-600">
                            {order.customers?.name || "Customer"}
                          </td>

                          <td className="py-3 pr-3 font-semibold text-gray-800">
                            {formatMoney(Number(order.total || 0))}
                          </td>

                          <td className="py-3">
                            <span className="capitalize text-xs font-semibold px-2 py-1 rounded-full bg-gray-100 text-gray-700">
                              {order.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Low Stock Products */}
            <div className="bg-white rounded-2xl shadow-sm p-6">
              <div className="flex justify-between items-center mb-5">
                <h3 className="text-lg font-bold text-gray-800">
                  Low Stock Alerts
                </h3>

                <Link
                  href="/inventory"
                  className="text-blue-600 text-sm font-semibold"
                >
                  Inventory →
                </Link>
              </div>

              {lowStockProducts.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-green-600 text-2xl mb-2">✓</p>
                  <p className="text-gray-600">
                    All products have sufficient stock.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {lowStockProducts.map((product) => (
                    <div
                      key={product.id}
                      className="flex justify-between items-center border-b last:border-0 pb-3"
                    >
                      <div>
                        <p className="font-semibold text-gray-800">
                          {product.name}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          Restock limit: {product.low_stock_limit}
                        </p>
                      </div>

                      <span className="bg-red-100 text-red-700 px-3 py-1 rounded-full text-sm font-bold">
                        {product.stock} left
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Recent Activity */}
          <section className="bg-white rounded-2xl shadow-sm p-6">
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-bold text-gray-800">
                Recent Activity
              </h3>

              <Link
                href="/orders"
                className="text-blue-600 text-sm font-semibold"
              >
                View Orders →
              </Link>
            </div>

            {recentActivity.length === 0 ? (
              <p className="text-gray-500 text-center py-6">
                No recent activity available.
              </p>
            ) : (
              <div className="space-y-4">
                {recentActivity.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-start gap-4 border-b last:border-0 pb-4"
                  >
                    <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                      🛒
                    </div>

                    <div className="flex-1">
                      <p className="font-semibold text-gray-800">
                        New order #{order.id.slice(0, 6)}
                      </p>

                      <p className="text-sm text-gray-500 mt-1">
                        {order.customers?.name || "Customer"} ·{" "}
                        {formatDate(order.created_at)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="font-bold text-gray-800">
                        {formatMoney(Number(order.total || 0))}
                      </p>

                      <p className="text-xs text-gray-500 capitalize mt-1">
                        {order.status}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Quick Actions */}
          <section>
            <h3 className="text-lg font-bold text-gray-800 mb-4">
              Quick Actions
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Link
                href="/products"
                className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl p-5 transition"
              >
                <p className="text-2xl mb-2">➕</p>
                <p className="font-bold">Add Product</p>
                <p className="text-sm text-blue-100 mt-1">
                  Add a new product
                </p>
              </Link>

              <Link
                href="/orders"
                className="bg-purple-600 hover:bg-purple-700 text-white rounded-xl p-5 transition"
              >
                <p className="text-2xl mb-2">🛒</p>
                <p className="font-bold">Manage Orders</p>
                <p className="text-sm text-purple-100 mt-1">
                  View and update orders
                </p>
              </Link>

              <Link
                href="/customers"
                className="bg-green-600 hover:bg-green-700 text-white rounded-xl p-5 transition"
              >
                <p className="text-2xl mb-2">👥</p>
                <p className="font-bold">Customers</p>
                <p className="text-sm text-green-100 mt-1">
                  Manage customers
                </p>
              </Link>

              <Link
                href="/analytics"
                className="bg-orange-500 hover:bg-orange-600 text-white rounded-xl p-5 transition"
              >
                <p className="text-2xl mb-2">📈</p>
                <p className="font-bold">View Analytics</p>
                <p className="text-sm text-orange-100 mt-1">
                  Check shop performance
                </p>
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}