
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Order = {
  id: string;
  total: number;
  status: string;
  created_at: string;
};

type Product = {
  id: string;
  name: string;
  price: number;
  stock: number;
  low_stock_limit: number;
};

type OrderItem = {
  order_id: string;
  product_id: string;
  quantity: number;
  price: number;
};

export default function AnalyticsPage() {
  const [supabase] = useState(() => createClient());

  const [isMounted, setIsMounted] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [ordersResult, productsResult, itemsResult] =
        await Promise.all([
          supabase
            .from("orders")
            .select("id, total, status, created_at")
            .order("created_at", { ascending: false }),

          supabase
            .from("products")
            .select("id, name, price, stock, low_stock_limit"),

          supabase
            .from("order_items")
            .select("order_id, product_id, quantity, price"),
        ]);

      if (ordersResult.error) throw ordersResult.error;
      if (productsResult.error) throw productsResult.error;
      if (itemsResult.error) throw itemsResult.error;

      setOrders((ordersResult.data ?? []) as Order[]);
      setProducts((productsResult.data ?? []) as Product[]);
      setOrderItems((itemsResult.data ?? []) as OrderItem[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load analytics."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const deliveredOrders = orders.filter(
    (order) => order.status?.toLowerCase() === "delivered"
  );

  const pendingOrders = orders.filter((order) =>
    ["pending", "accepted", "packed"].includes(
      order.status?.toLowerCase()
    )
  );

  const totalRevenue = deliveredOrders.reduce(
    (sum, order) => sum + Number(order.total || 0),
    0
  );

  const pendingAmount = pendingOrders.reduce(
    (sum, order) => sum + Number(order.total || 0),
    0
  );

  const totalStock = products.reduce(
    (sum, product) => sum + Number(product.stock || 0),
    0
  );

  const lowStockProducts = products.filter(
    (product) =>
      Number(product.stock) > 0 &&
      Number(product.stock) <= Number(product.low_stock_limit)
  );

  const outOfStockProducts = products.filter(
    (product) => Number(product.stock) <= 0
  );

  // Monthly revenue calculation
  const monthlySales = useMemo(() => {
    if (!isMounted) return [];

    const months = [];

    for (let i = 5; i >= 0; i--) {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() - i);

      const monthOrders = deliveredOrders.filter((order) => {
        const orderDate = new Date(order.created_at);

        return (
          orderDate.getMonth() === date.getMonth() &&
          orderDate.getFullYear() === date.getFullYear()
        );
      });

      const revenue = monthOrders.reduce(
        (sum, order) => sum + Number(order.total || 0),
        0
      );

      months.push({
        label: date.toLocaleDateString("en-IN", {
          month: "short",
          year: "2-digit",
        }),
        revenue,
      });
    }

    return months;
  }, [deliveredOrders, isMounted]);

  const maxMonthlyRevenue = Math.max(
    ...monthlySales.map((month) => month.revenue),
    1
  );

  // Best-selling products
  const bestSellingProducts = useMemo(() => {
    const sales: Record<
      string,
      { name: string; quantity: number; revenue: number }
    > = {};

    orderItems.forEach((item) => {
      const product = products.find(
        (p) => p.id === item.product_id
      );

      const order = orders.find(
        (o) => o.id === item.order_id
      );

      if (
        !product ||
        !order ||
        order.status?.toLowerCase() === "cancelled"
      ) {
        return;
      }

      if (!sales[item.product_id]) {
        sales[item.product_id] = {
          name: product.name,
          quantity: 0,
          revenue: 0,
        };
      }

      sales[item.product_id].quantity += Number(item.quantity);
      sales[item.product_id].revenue +=
        Number(item.price) * Number(item.quantity);
    });

    return Object.values(sales)
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);
  }, [orderItems, products, orders]);

  const statusCounts = [
    {
      name: "Pending",
      count: orders.filter(
        (o) => o.status?.toLowerCase() === "pending"
      ).length,
      color: "bg-yellow-500",
    },
    {
      name: "Accepted",
      count: orders.filter(
        (o) => o.status?.toLowerCase() === "accepted"
      ).length,
      color: "bg-blue-500",
    },
    {
      name: "Packed",
      count: orders.filter(
        (o) => o.status?.toLowerCase() === "packed"
      ).length,
      color: "bg-purple-500",
    },
    {
      name: "Delivered",
      count: deliveredOrders.length,
      color: "bg-green-500",
    },
    {
      name: "Cancelled",
      count: orders.filter(
        (o) => o.status?.toLowerCase() === "cancelled"
      ).length,
      color: "bg-red-500",
    },
  ];

  const totalStatusOrders = orders.length;
  const recentOrders = orders.slice(0, 5);

  const stats = [
    {
      title: "Total Orders",
      value: orders.length,
      icon: "🛒",
      color: "text-blue-700",
    },
    {
      title: "Delivered Orders",
      value: deliveredOrders.length,
      icon: "✅",
      color: "text-green-700",
    },
    {
      title: "Pending Orders",
      value: pendingOrders.length,
      icon: "⏳",
      color: "text-orange-600",
    },
    {
      title: "Total Revenue",
      value: `₹${totalRevenue.toLocaleString("en-IN")}`,
      icon: "💰",
      color: "text-purple-700",
    },
    {
      title: "Total Products",
      value: products.length,
      icon: "📦",
      color: "text-indigo-700",
    },
    {
      title: "Available Stock",
      value: totalStock,
      icon: "🏬",
      color: "text-teal-700",
    },
  ];

  return (
    <main className="min-h-screen bg-gray-100 p-5 md:p-8">
      <div className="mx-auto max-w-7xl">

        {/* Header */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Shop Analytics
            </h1>

            <p className="mt-2 text-gray-600">
              Monitor your shop's performance and business activity.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={loadAnalytics}
              disabled={loading}
              className="rounded-lg border border-gray-400 bg-white px-4 py-2 text-gray-900 hover:bg-gray-100 disabled:opacity-50"
            >
              {loading ? "Loading..." : "Refresh"}
            </button>

            <Link
              href="/dashboard"
              className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-lg bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl bg-white p-10 text-center text-gray-600 shadow-sm">
            Loading analytics...
          </div>
        ) : (
          <>
            {/* Statistics */}
            <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {stats.map((stat) => (
                <div
                  key={stat.title}
                  className="rounded-xl border bg-white p-6 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-gray-600">
                      {stat.title}
                    </p>
                    <span className="text-2xl">{stat.icon}</span>
                  </div>

                  <h2 className={`mt-4 text-3xl font-bold ${stat.color}`}>
                    {stat.value}
                  </h2>
                </div>
              ))}
            </section>

            {/* Monthly Sales Chart */}
            <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-gray-900">
                Monthly Sales Overview
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Revenue from delivered orders over the last six months.
              </p>

              <div className="mt-8 flex h-64 items-end justify-around gap-3 border-b border-gray-200 pb-2">
                {monthlySales.map((month) => (
                  <div
                    key={month.label}
                    className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                  >
                    <span className="text-xs font-semibold text-gray-700">
                      ₹{month.revenue.toLocaleString("en-IN")}
                    </span>

                    <div
                      className="w-full max-w-16 rounded-t-lg bg-blue-600 transition-all"
                      style={{
                        height: `${
                          month.revenue > 0
                            ? Math.max(
                                (month.revenue / maxMonthlyRevenue) * 75,
                                5
                              )
                            : 0
                        }%`,
                      }}
                    />

                    <span className="text-xs font-medium text-gray-600">
                      {month.label}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Revenue and Inventory */}
            <section className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="rounded-xl border bg-white p-6 shadow-sm">
                <h2 className="text-xl font-semibold text-gray-900">
                  Revenue Overview
                </h2>

                <p className="mt-5 text-sm text-gray-600">
                  Revenue from delivered orders
                </p>

                <h3 className="mt-2 text-3xl font-bold text-green-700">
                  ₹{totalRevenue.toLocaleString("en-IN")}
                </h3>

                <div className="mt-6 border-t pt-4">
                  <p className="text-sm text-gray-600">
                    Value of pending and in-progress orders
                  </p>

                  <p className="mt-2 text-2xl font-bold text-orange-600">
                    ₹{pendingAmount.toLocaleString("en-IN")}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border bg-white p-6 shadow-sm">
                <h2 className="text-xl font-semibold text-gray-900">
                  Inventory Overview
                </h2>

                <div className="mt-5 space-y-5">
                  <div className="flex justify-between">
                    <span className="text-gray-600">
                      Low Stock Products
                    </span>
                    <span className="font-bold text-orange-600">
                      {lowStockProducts.length}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-gray-600">
                      Out of Stock
                    </span>
                    <span className="font-bold text-red-600">
                      {outOfStockProducts.length}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-gray-600">
                      Total Stock Units
                    </span>
                    <span className="font-bold text-blue-700">
                      {totalStock}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Order Status Breakdown */}
            <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-gray-900">
                Order Status Analysis
              </h2>

              <div className="mt-6 space-y-5">
                {statusCounts.map((status) => {
                  const percentage =
                    totalStatusOrders > 0
                      ? (status.count / totalStatusOrders) * 100
                      : 0;

                  return (
                    <div key={status.name}>
                      <div className="mb-2 flex justify-between text-sm">
                        <span className="font-medium text-gray-700">
                          {status.name}
                        </span>
                        <span className="text-gray-600">
                          {status.count} orders ({percentage.toFixed(1)}%)
                        </span>
                      </div>

                      <div className="h-3 overflow-hidden rounded-full bg-gray-200">
                        <div
                          className={`h-full rounded-full ${status.color}`}
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Best Selling Products */}
            <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-gray-900">
                Best-Selling Products
              </h2>

              {bestSellingProducts.length === 0 ? (
                <p className="py-8 text-center text-gray-600">
                  No product sales available yet.
                </p>
              ) : (
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full text-left text-sm text-gray-900">
                    <thead className="bg-gray-100 text-gray-800">
                      <tr>
                        <th className="p-3">Product</th>
                        <th className="p-3">Units Sold</th>
                        <th className="p-3">Sales Value</th>
                      </tr>
                    </thead>

                    <tbody>
                      {bestSellingProducts.map((product, index) => (
                        <tr
                          key={product.name}
                          className="border-t border-gray-200"
                        >
                          <td className="p-3 font-medium">
                            {index + 1}. {product.name}
                          </td>

                          <td className="p-3">
                            {product.quantity}
                          </td>

                          <td className="p-3 font-semibold text-green-700">
                            ₹{product.revenue.toLocaleString("en-IN")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Recent Orders */}
            <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-xl font-semibold text-gray-900">
                Recent Orders
              </h2>

              {recentOrders.length === 0 ? (
                <p className="py-6 text-center text-gray-600">
                  No orders available yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm text-gray-900">
                    <thead className="bg-gray-100 text-gray-800">
                      <tr>
                        <th className="p-3">Order ID</th>
                        <th className="p-3">Date</th>
                        <th className="p-3">Amount</th>
                        <th className="p-3">Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {recentOrders.map((order) => (
                        <tr
                          key={order.id}
                          className="border-t border-gray-200"
                        >
                          <td className="p-3">
                            {order.id.slice(0, 8)}
                          </td>

                          <td className="p-3">
                            {isMounted
                              ? new Date(order.created_at).toLocaleDateString(
                                  "en-IN"
                                )
                              : "—"}
                          </td>

                          <td className="p-3 font-medium">
                            ₹{Number(order.total).toLocaleString("en-IN")}
                          </td>

                          <td className="p-3 capitalize">
                            {order.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
