
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  name: string;
  category: string | null;
  price: number;
  stock: number;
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
  phone: string | null;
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
  { name: "Search", icon: "🔎", href: "/search" },
  { name: "Settings", icon: "⚙️", href: "/settings" },
];

export default function SearchPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [searchText, setSearchText] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  async function handleSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const term = searchText.trim();

    if (!term) {
      setError("Please enter something to search.");
      return;
    }

    setLoading(true);
    setError("");
    setSearched(false);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const productSearch = supabase
        .from("products")
        .select("id, name, category, price, stock")
        .or(`name.ilike.%${term}%,category.ilike.%${term}%`)
        .limit(50);

      const customerSearch = supabase
        .from("customers")
        .select("id, name, phone")
        .or(`name.ilike.%${term}%,phone.ilike.%${term}%`)
        .limit(50);

      const orderSearch = supabase
        .from("orders")
        .select("id, status, total, created_at")
        .ilike("status", `%${term}%`)
        .limit(50);

      const isUUID =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          term
        );

      const [productResult, customerResult, orderResult, exactOrderResult] =
        await Promise.all([
          productSearch,
          customerSearch,
          orderSearch,
          isUUID
            ? supabase
                .from("orders")
                .select("id, status, total, created_at")
                .eq("id", term)
                .limit(1)
            : Promise.resolve({ data: [], error: null }),
        ]);

      if (productResult.error) throw productResult.error;
      if (customerResult.error) throw customerResult.error;
      if (orderResult.error) throw orderResult.error;
      if (exactOrderResult.error) throw exactOrderResult.error;

      const foundOrders = [
        ...(orderResult.data || []),
        ...(exactOrderResult.data || []),
      ];

      const uniqueOrders = Array.from(
        new Map(foundOrders.map((order) => [order.id, order])).values()
      );

      setProducts((productResult.data || []) as Product[]);
      setCustomers((customerResult.data || []) as Customer[]);
      setOrders(uniqueOrders as Order[]);
      setSearched(true);
    } catch (err: unknown) {
      console.error("Search error:", err);
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  function clearSearch() {
    setSearchText("");
    setProducts([]);
    setOrders([]);
    setCustomers([]);
    setSearched(false);
    setError("");
  }

  const totalResults =
    products.length + orders.length + customers.length;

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
          {menuItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex shrink-0 items-center gap-3 rounded-lg px-4 py-3 text-sm ${
                item.href === "/search"
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <span>{item.icon}</span>
              <span>{item.name}</span>
            </Link>
          ))}
        </nav>

        <div className="hidden border-t border-slate-700 p-4 md:block">
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              router.replace("/login");
            }}
            className="w-full rounded-lg px-4 py-3 text-left text-sm text-red-300 hover:bg-slate-800"
          >
            🚪 Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 p-4 sm:p-6 md:ml-64 lg:p-8">
        <div className="mb-8">
          <p className="text-sm text-gray-500">Smart Shop Manager</p>
          <h2 className="mt-1 text-3xl font-bold text-gray-900">
            Global Search 🔎
          </h2>
          <p className="mt-2 text-gray-600">
            Search products, orders and customers from one place.
          </p>
        </div>

        {/* Search Box */}
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-7">
          <form onSubmit={handleSearch}>
            <label className="mb-2 block text-sm font-semibold text-gray-800">
              What are you looking for?
            </label>

            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search product, customer, order ID or status..."
                className="min-w-0 flex-1 rounded-lg border border-gray-300 px-4 py-3 text-gray-900 outline-none placeholder:text-gray-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />

              <button
                type="submit"
                disabled={loading}
                className="rounded-lg bg-blue-600 px-7 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {loading ? "Searching..." : "🔎 Search"}
              </button>

              <button
                type="button"
                onClick={clearSearch}
                className="rounded-lg bg-gray-100 px-5 py-3 font-semibold text-gray-700 hover:bg-gray-200"
              >
                Clear
              </button>
            </div>
          </form>

          {error && (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
        </section>

        {/* Results */}
        {searched && (
          <div className="mt-7 space-y-6">
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Total Search Results</p>
              <h3 className="mt-1 text-3xl font-bold text-gray-900">
                {totalResults}
              </h3>
              <p className="mt-1 text-sm text-gray-500">
                {products.length} products · {orders.length} orders ·{" "}
                {customers.length} customers
              </p>
            </div>

            {/* Products */}
            <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
              <div className="border-b border-gray-100 p-5">
                <h3 className="text-lg font-bold text-gray-900">
                  📦 Products ({products.length})
                </h3>
              </div>

              {products.length === 0 ? (
                <p className="p-5 text-sm text-gray-500">
                  No matching products found.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        <th className="p-4">Product</th>
                        <th className="p-4">Category</th>
                        <th className="p-4">Price</th>
                        <th className="p-4">Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-gray-700">
                      {products.map((product) => (
                        <tr key={product.id}>
                          <td className="p-4 font-medium text-gray-900">
                            {product.name}
                          </td>
                          <td className="p-4">
                            {product.category || "Uncategorized"}
                          </td>
                          <td className="p-4">₹{product.price}</td>
                          <td className="p-4">{product.stock}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="border-t border-gray-100 p-4">
                <Link
                  href="/products"
                  className="text-sm font-semibold text-blue-600 hover:underline"
                >
                  Open Products →
                </Link>
              </div>
            </section>

            {/* Orders */}
            <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
              <div className="border-b border-gray-100 p-5">
                <h3 className="text-lg font-bold text-gray-900">
                  🛒 Orders ({orders.length})
                </h3>
              </div>

              {orders.length === 0 ? (
                <p className="p-5 text-sm text-gray-500">
                  No matching orders found.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        <th className="p-4">Order ID</th>
                        <th className="p-4">Status</th>
                        <th className="p-4">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-gray-700">
                      {orders.map((order) => (
                        <tr key={order.id}>
                          <td className="p-4 font-medium text-gray-900">
                            {order.id.slice(0, 8)}
                          </td>
                          <td className="p-4 capitalize">{order.status}</td>
                          <td className="p-4">₹{order.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="border-t border-gray-100 p-4">
                <Link
                  href="/orders"
                  className="text-sm font-semibold text-blue-600 hover:underline"
                >
                  Open Orders →
                </Link>
              </div>
            </section>

            {/* Customers */}
            <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
              <div className="border-b border-gray-100 p-5">
                <h3 className="text-lg font-bold text-gray-900">
                  👥 Customers ({customers.length})
                </h3>
              </div>

              {customers.length === 0 ? (
                <p className="p-5 text-sm text-gray-500">
                  No matching customers found.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        <th className="p-4">Name</th>
                        <th className="p-4">Phone</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-gray-700">
                      {customers.map((customer) => (
                        <tr key={customer.id}>
                          <td className="p-4 font-medium text-gray-900">
                            {customer.name}
                          </td>
                          <td className="p-4">
                            {customer.phone || "Not provided"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="border-t border-gray-100 p-4">
                <Link
                  href="/customers"
                  className="text-sm font-semibold text-blue-600 hover:underline"
                >
                  Open Customers →
                </Link>
              </div>
            </section>
          </div>
        )}

        {!searched && !loading && (
          <div className="mt-7 rounded-xl border border-gray-200 bg-white px-5 py-14 text-center shadow-sm">
            <div className="text-5xl">🔎</div>
            <h3 className="mt-4 text-lg font-bold text-gray-900">
              Search your shop data
            </h3>
            <p className="mt-2 text-sm text-gray-500">
              Enter a product name, customer name, phone number, order status
              or complete order ID.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
