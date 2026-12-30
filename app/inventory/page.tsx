
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  stock: number;
  low_stock_limit: number | null;
  price: number;
  image_url: string | null;
};

type StockMovement = {
  id: string;
  product_id: string;
  movement_type: string;
  quantity: number;
  previous_stock: number;
  new_stock: number;
  note: string | null;
  created_at: string;
  products: { name: string } | null;
};

export default function InventoryPage() {
  const [supabase] = useState(() => createClient());

  const [products, setProducts] = useState<Product[]>([]);
  const [history, setHistory] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState("");
  const [restockAmounts, setRestockAmounts] = useState<
    Record<string, string>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [success, setSuccess] = useState("");

  async function loadInventory() {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("products")
      .select(
        "id, name, sku, category, stock, low_stock_limit, price, image_url"
      )
      .order("name");

    if (error) {
      setError(error.message);
    } else {
      setProducts((data ?? []) as Product[]);
    }

    setLoading(false);
  }

  async function loadHistory() {
    setHistoryLoading(true);

    const { data, error } = await supabase
      .from("stock_movements")
      .select(
        "id, product_id, movement_type, quantity, previous_stock, new_stock, note, created_at, products(name)"
      )
      .eq("movement_type", "stock_in")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      setError(error.message);
    } else {
      setHistory((data ?? []) as unknown as StockMovement[]);
    }

    setHistoryLoading(false);
  }

  useEffect(() => {
    loadInventory();
    loadHistory();
  }, []);

  async function restockProduct(product: Product) {
    const amountText = restockAmounts[product.id] ?? "";
    const amount = Number(amountText);

    setError("");
    setSuccess("");

    if (
      !amountText.trim() ||
      !Number.isSafeInteger(amount) ||
      amount <= 0
    ) {
      setError("Please enter a valid positive whole-number quantity.");
      return;
    }

    setSavingId(product.id);

    const { data, error } = await supabase.rpc("restock_product", {
      p_product_id: product.id,
      p_quantity: amount,
    });

    if (error) {
      setError(error.message);
      setSavingId(null);
      return;
    }

    const result = Array.isArray(data) ? data[0] : data;

    if (!result) {
      setError("Restocking could not be confirmed. Please refresh.");
      setSavingId(null);
      return;
    }

    const newStock = Number(result.new_stock);

    setProducts((current) =>
      current.map((item) =>
        item.id === product.id
          ? { ...item, stock: newStock }
          : item
      )
    );

    setRestockAmounts((current) => ({
      ...current,
      [product.id]: "",
    }));

    setSuccess(
      `${product.name} restocked successfully! Added ${amount} units. New stock: ${newStock}.`
    );

    setSavingId(null);

    await loadHistory();
  }

  const totalProducts = products.length;

  const totalStock = products.reduce(
    (sum, product) => sum + Number(product.stock),
    0
  );

  const lowStockProducts = products.filter(
    (product) =>
      product.stock > 0 &&
      product.stock <= (product.low_stock_limit ?? 5)
  );

  const outOfStockProducts = products.filter(
    (product) => product.stock === 0
  );

  return (
    <main className="min-h-screen bg-gray-100 p-5 md:p-8">
      <div className="mx-auto max-w-7xl">

        {/* Header */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Inventory Management
            </h1>
            <p className="mt-2 text-gray-600">
              Monitor stock, manage availability and record restocking.
            </p>
          </div>

          <Link
            href="/dashboard"
            className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
          >
            Back to Dashboard
          </Link>
        </div>

        {/* Messages */}
        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-lg border border-green-200 bg-green-50 p-4 text-green-700">
            {success}
          </div>
        )}

        {/* Summary Cards */}
        <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-gray-600">
              Total Products
            </p>
            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {totalProducts}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-gray-600">
              Total Stock
            </p>
            <h2 className="mt-2 text-3xl font-bold text-blue-700">
              {totalStock}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-gray-600">
              Low Stock Products
            </p>
            <h2 className="mt-2 text-3xl font-bold text-orange-600">
              {lowStockProducts.length}
            </h2>
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-gray-600">
              Out of Stock
            </p>
            <h2 className="mt-2 text-3xl font-bold text-red-600">
              {outOfStockProducts.length}
            </h2>
          </div>
        </div>

        {/* Inventory Table */}
        <section className="mb-8 rounded-xl border border-gray-300 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-gray-900">
              Current Inventory & Restocking
            </h2>

            <div className="flex gap-3">
              <Link
                href="/products"
                className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
              >
                Manage Products
              </Link>

              <button
                onClick={loadInventory}
                disabled={loading || savingId !== null}
                className="rounded-lg border border-gray-400 px-4 py-2 text-gray-900 hover:bg-gray-100 disabled:opacity-50"
              >
                {loading ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>

          {loading ? (
            <p className="py-8 text-center text-gray-600">
              Loading inventory...
            </p>
          ) : products.length === 0 ? (
            <p className="py-8 text-center text-gray-600">
              No products available. Add products first.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm text-gray-900">
                <thead className="bg-gray-100 text-gray-800">
                  <tr>
                    <th className="p-3">Image</th>
                    <th className="p-3">Product</th>
                    <th className="p-3">SKU</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Price</th>
                    <th className="p-3">Available Stock</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Restock Quantity</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>

                <tbody>
                  {products.map((product) => {
                    const isOutOfStock = product.stock === 0;

                    const isLowStock =
                      product.stock > 0 &&
                      product.stock <= (product.low_stock_limit ?? 5);

                    return (
                      <tr
                        key={product.id}
                        className="border-t border-gray-200 hover:bg-gray-50"
                      >
                        <td className="p-3">
                          {product.image_url ? (
                            <img
                              src={product.image_url}
                              alt={product.name}
                              className="h-16 w-16 rounded-lg border border-gray-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-gray-100 text-2xl">
                              📦
                            </div>
                          )}
                        </td>

                        <td className="p-3 font-semibold">
                          {product.name}
                        </td>

                        <td className="p-3">{product.sku ?? "—"}</td>

                        <td className="p-3">
                          {product.category ?? "—"}
                        </td>

                        <td className="p-3 font-medium">
                          ₹{Number(product.price).toFixed(2)}
                        </td>

                        <td className="p-3 font-semibold">
                          {product.stock}
                        </td>

                        <td className="p-3">
                          {isOutOfStock ? (
                            <span className="whitespace-nowrap rounded-full bg-red-100 px-3 py-1 font-medium text-red-700">
                              Out of Stock
                            </span>
                          ) : isLowStock ? (
                            <span className="whitespace-nowrap rounded-full bg-orange-100 px-3 py-1 font-medium text-orange-700">
                              Low Stock
                            </span>
                          ) : (
                            <span className="whitespace-nowrap rounded-full bg-green-100 px-3 py-1 font-medium text-green-700">
                              In Stock
                            </span>
                          )}
                        </td>

                        <td className="p-3">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={restockAmounts[product.id] ?? ""}
                            onChange={(e) =>
                              setRestockAmounts((current) => ({
                                ...current,
                                [product.id]: e.target.value,
                              }))
                            }
                            placeholder="Enter quantity"
                            disabled={savingId !== null}
                            className="w-36 rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
                          />
                        </td>

                        <td className="p-3">
                          <button
                            onClick={() => restockProduct(product)}
                            disabled={savingId !== null}
                            className="whitespace-nowrap rounded-lg bg-green-600 px-4 py-2 font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {savingId === product.id
                              ? "Updating..."
                              : "Restock"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Restock History */}
        <section className="rounded-xl border border-gray-300 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                Restock History
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Record of the latest 50 manual restocking activities.
              </p>
            </div>

            <button
              onClick={loadHistory}
              disabled={historyLoading}
              className="rounded-lg border border-gray-400 px-4 py-2 text-gray-900 hover:bg-gray-100 disabled:opacity-50"
            >
              {historyLoading ? "Refreshing..." : "Refresh History"}
            </button>
          </div>

          {historyLoading ? (
            <p className="py-8 text-center text-gray-600">
              Loading restock history...
            </p>
          ) : history.length === 0 ? (
            <p className="py-8 text-center text-gray-600">
              No restocking activity recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[750px] text-left text-sm text-gray-900">
                <thead className="bg-gray-100 text-gray-800">
                  <tr>
                    <th className="p-3">Product</th>
                    <th className="p-3">Movement</th>
                    <th className="p-3">Quantity Added</th>
                    <th className="p-3">Previous Stock</th>
                    <th className="p-3">New Stock</th>
                    <th className="p-3">Date & Time</th>
                  </tr>
                </thead>

                <tbody>
                  {history.map((movement) => (
                    <tr
                      key={movement.id}
                      className="border-t border-gray-200 hover:bg-gray-50"
                    >
                      <td className="p-3 font-semibold">
                        {movement.products?.name ?? "Unknown Product"}
                      </td>

                      <td className="p-3">
                        <span className="rounded-full bg-green-100 px-3 py-1 font-medium text-green-700">
                          Stock In
                        </span>
                      </td>

                      <td className="p-3 font-semibold text-green-700">
                        +{movement.quantity}
                      </td>

                      <td className="p-3">
                        {movement.previous_stock}
                      </td>

                      <td className="p-3 font-semibold">
                        {movement.new_stock}
                      </td>

                      <td className="p-3 whitespace-nowrap">
                        {new Date(movement.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

      </div>
    </main>
  );
}
