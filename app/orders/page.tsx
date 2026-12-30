
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Order = {
  id: string;
  customer_id: string | null;
  status: string;
  total: number;
  created_at: string;
};

type Customer = {
  id: string;
  name: string;
  phone: string | null;
};

type Product = {
  id: string;
  name: string;
  price: number;
  stock: number;
};

type OrderItemForm = {
  lineId: string;
  productId: string;
  quantity: number;
};

const statuses = [
  "pending",
  "accepted",
  "packed",
  "delivered",
  "cancelled",
];

export default function OrdersPage() {
  const [supabase] = useState(() => createClient());

  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [selectedCustomer, setSelectedCustomer] = useState("");

  // Search and filter states
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [orderItems, setOrderItems] = useState<OrderItemForm[]>([
    {
      lineId: "first-line",
      productId: "",
      quantity: 1,
    },
  ]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [ordersResult, customersResult, productsResult] =
        await Promise.all([
          supabase
            .from("orders")
            .select("id, customer_id, status, total, created_at")
            .order("created_at", { ascending: false }),

          supabase
            .from("customers")
            .select("id, name, phone")
            .order("name"),

          supabase
            .from("products")
            .select("id, name, price, stock")
            .order("name"),
        ]);

      if (ordersResult.error) throw ordersResult.error;
      if (customersResult.error) throw customersResult.error;
      if (productsResult.error) throw productsResult.error;

      setOrders((ordersResult.data ?? []) as Order[]);
      setCustomers((customersResult.data ?? []) as Customer[]);
      setProducts((productsResult.data ?? []) as Product[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load orders."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  function addProductRow() {
    setOrderItems((previous) => [
      ...previous,
      {
        lineId: crypto.randomUUID(),
        productId: "",
        quantity: 1,
      },
    ]);
  }

  function removeProductRow(lineId: string) {
    setOrderItems((previous) =>
      previous.length > 1
        ? previous.filter((item) => item.lineId !== lineId)
        : previous
    );
  }

  function updateProductRow(
    lineId: string,
    field: "productId" | "quantity",
    value: string | number
  ) {
    setOrderItems((previous) =>
      previous.map((item) =>
        item.lineId === lineId
          ? { ...item, [field]: value }
          : item
      )
    );
  }

  const totalAmount = orderItems.reduce((sum, item) => {
    const product = products.find(
      (p) => p.id === item.productId
    );

    return sum + (product ? product.price * item.quantity : 0);
  }, 0);

  // Filter orders by customer name, order ID and status
  const filteredOrders = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();

    return orders.filter((order) => {
      const customerName = customers.find(
        (customer) => customer.id === order.customer_id
      )?.name ?? "Unknown Customer";

      const matchesSearch =
        !search ||
        order.id.toLowerCase().includes(search) ||
        order.id.slice(0, 8).toLowerCase().includes(search) ||
        customerName.toLowerCase().includes(search);

      const matchesStatus =
        statusFilter === "all" ||
        order.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [orders, customers, searchTerm, statusFilter]);

  function clearFilters() {
    setSearchTerm("");
    setStatusFilter("all");
  }

  async function createOrder(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    setError("");

    if (!selectedCustomer) {
      setError("Please select a customer.");
      return;
    }

    if (orderItems.some((item) => !item.productId)) {
      setError("Please select a product for every order item.");
      return;
    }

    const selectedProducts = orderItems.map((item) => {
      const product = products.find(
        (p) => p.id === item.productId
      );

      return { item, product };
    });

    if (selectedProducts.some(({ product }) => !product)) {
      setError("One or more selected products are unavailable.");
      return;
    }

    for (const { item, product } of selectedProducts) {
      if (
        !Number.isInteger(item.quantity) ||
        item.quantity < 1
      ) {
        setError("Quantity must be at least 1.");
        return;
      }

      if (item.quantity > Number(product!.stock)) {
        setError(
          `Only ${product!.stock} units of ${product!.name} are available.`
        );
        return;
      }
    }

    const quantityByProduct: Record<string, number> = {};

    for (const item of orderItems) {
      quantityByProduct[item.productId] =
        (quantityByProduct[item.productId] || 0) +
        item.quantity;
    }

    for (const [productId, quantity] of Object.entries(
      quantityByProduct
    )) {
      const product = products.find(
        (p) => p.id === productId
      );

      if (product && quantity > Number(product.stock)) {
        setError(
          `The total quantity for ${product.name} exceeds available stock.`
        );
        return;
      }
    }

    setSaving(true);

    try {
      const { data: orderId, error: orderError } =
        await supabase.rpc("create_order_with_items", {
          p_customer_id: selectedCustomer,
          p_items: orderItems.map((item) => ({
            product_id: item.productId,
            quantity: item.quantity,
          })),
        });

      if (orderError) throw orderError;

      setSelectedCustomer("");

      setOrderItems([
        {
          lineId: crypto.randomUUID(),
          productId: "",
          quantity: 1,
        },
      ]);

      setShowForm(false);

      await loadOrders();

      alert(
        `Order created successfully! Order ID: ${orderId}`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create order."
      );
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    setUpdatingId(id);
    setError("");

    const { error } = await supabase
      .from("orders")
      .update({ status })
      .eq("id", id);

    if (error) {
      setError(error.message);
    } else {
      await loadOrders();
    }

    setUpdatingId(null);
  }

  function getCustomerName(customerId: string | null) {
    if (!customerId) return "Unknown Customer";

    return (
      customers.find(
        (customer) => customer.id === customerId
      )?.name ?? "Unknown Customer"
    );
  }

  function getStatusStyle(status: string) {
    switch (status) {
      case "pending":
        return "bg-yellow-100 text-yellow-800";
      case "accepted":
        return "bg-blue-100 text-blue-800";
      case "packed":
        return "bg-purple-100 text-purple-800";
      case "delivered":
        return "bg-green-100 text-green-800";
      case "cancelled":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  }

  return (
    <main className="min-h-screen bg-gray-100 p-5 md:p-8">
      <div className="mx-auto max-w-7xl">

        {/* Page Header */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Orders Management
            </h1>

            <p className="mt-2 text-gray-600">
              Create, view and manage customer orders.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 font-medium text-gray-800 hover:bg-gray-100"
            >
              Back to Dashboard
            </Link>

            <button
              onClick={() => {
                setError("");
                setShowForm(!showForm);
              }}
              className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
            >
              {showForm ? "Close Form" : "+ Create New Order"}
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-lg bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* Create Order Form */}
        {showForm && (
          <section className="mb-8 rounded-xl border bg-white p-6 shadow-sm">
            <h2 className="mb-6 text-xl font-bold text-gray-900">
              Create New Order
            </h2>

            <form
              onSubmit={createOrder}
              className="space-y-6"
            >
              <div>
                <label className="mb-2 block text-sm font-semibold text-gray-800">
                  Select Customer
                </label>

                <select
                  value={selectedCustomer}
                  onChange={(e) =>
                    setSelectedCustomer(e.target.value)
                  }
                  required
                  className="w-full rounded-lg border border-gray-400 bg-white p-3 text-gray-900"
                >
                  <option value="">Choose a customer</option>

                  {customers.map((customer) => (
                    <option
                      key={customer.id}
                      value={customer.id}
                    >
                      {customer.name}
                      {customer.phone
                        ? ` - ${customer.phone}`
                        : ""}
                    </option>
                  ))}
                </select>

                {customers.length === 0 && (
                  <p className="mt-2 text-sm text-red-600">
                    No customers found. Add a customer before creating an order.
                  </p>
                )}
              </div>

              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-semibold text-gray-900">
                    Order Products
                  </h3>

                  <button
                    type="button"
                    onClick={addProductRow}
                    className="rounded-lg border border-blue-600 px-3 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50"
                  >
                    + Add Another Product
                  </button>
                </div>

                {orderItems.map((item) => {
                  const selectedProduct = products.find(
                    (p) => p.id === item.productId
                  );

                  const lineTotal = selectedProduct
                    ? selectedProduct.price * item.quantity
                    : 0;

                  return (
                    <div
                      key={item.lineId}
                      className="mb-4 grid grid-cols-1 items-end gap-4 rounded-lg border border-gray-200 bg-gray-50 p-4 md:grid-cols-4"
                    >
                      <div className="md:col-span-2">
                        <label className="mb-2 block text-sm font-medium text-gray-800">
                          Product
                        </label>

                        <select
                          value={item.productId}
                          onChange={(e) =>
                            updateProductRow(
                              item.lineId,
                              "productId",
                              e.target.value
                            )
                          }
                          required
                          className="w-full rounded-lg border border-gray-400 bg-white p-3 text-gray-900"
                        >
                          <option value="">Select product</option>

                          {products.map((product) => (
                            <option
                              key={product.id}
                              value={product.id}
                              disabled={
                                orderItems.some(
                                  (other) =>
                                    other.lineId !== item.lineId &&
                                    other.productId === product.id
                                ) ||
                                Number(product.stock) <= 0
                              }
                            >
                              {product.name} - ₹
                              {Number(product.price).toFixed(2)}
                              {" | Stock: "}
                              {product.stock}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-2 block text-sm font-medium text-gray-800">
                          Quantity
                        </label>

                        <input
                          type="number"
                          min="1"
                          max={selectedProduct?.stock ?? undefined}
                          value={item.quantity}
                          onChange={(e) =>
                            updateProductRow(
                              item.lineId,
                              "quantity",
                              Number(e.target.value)
                            )
                          }
                          required
                          className="w-full rounded-lg border border-gray-400 bg-white p-3 text-gray-900"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <p className="font-semibold text-gray-900">
                          ₹{lineTotal.toFixed(2)}
                        </p>

                        <button
                          type="button"
                          onClick={() =>
                            removeProductRow(item.lineId)
                          }
                          disabled={orderItems.length === 1}
                          className="rounded-lg bg-red-100 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-200 disabled:opacity-40"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-blue-50 p-5">
                <span className="text-lg font-semibold text-gray-800">
                  Order Total
                </span>

                <span className="text-2xl font-bold text-blue-700">
                  ₹
                  {totalAmount.toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>

              <button
                type="submit"
                disabled={
                  saving ||
                  customers.length === 0 ||
                  products.length === 0 ||
                  !selectedCustomer
                }
                className="w-full rounded-lg bg-green-600 px-5 py-3 font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Creating Order..." : "Save Order"}
              </button>
            </form>
          </section>
        )}

        {/* Order Statistics */}
        <section className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: "Total Orders",
              value: orders.length,
              color: "text-blue-700",
            },
            {
              title: "Pending Orders",
              value: orders.filter(
                (o) => o.status === "pending"
              ).length,
              color: "text-yellow-700",
            },
            {
              title: "Delivered Orders",
              value: orders.filter(
                (o) => o.status === "delivered"
              ).length,
              color: "text-green-700",
            },
            {
              title: "Cancelled Orders",
              value: orders.filter(
                (o) => o.status === "cancelled"
              ).length,
              color: "text-red-700",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl border bg-white p-6 shadow-sm"
            >
              <p className="text-sm font-medium text-gray-600">
                {item.title}
              </p>

              <h2
                className={`mt-2 text-3xl font-bold ${item.color}`}
              >
                {item.value}
              </h2>
            </div>
          ))}
        </section>

        {/* All Orders */}
        <section className="rounded-xl border bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-semibold text-gray-900">
              All Orders
            </h2>

            <button
              onClick={loadOrders}
              disabled={loading}
              className="rounded-lg border border-gray-400 px-4 py-2 text-gray-900 hover:bg-gray-100 disabled:opacity-50"
            >
              {loading ? "Loading..." : "Refresh"}
            </button>
          </div>

          {/* Search and Filter */}
          <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-2 block text-sm font-semibold text-gray-800">
                Search Orders
              </label>

              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by order ID or customer name..."
                className="w-full rounded-lg border border-gray-400 bg-white p-3 text-gray-900 placeholder:text-gray-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-gray-800">
                Filter by Status
              </label>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-lg border border-gray-400 bg-white p-3 text-gray-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="all">All Statuses</option>

                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {status.charAt(0).toUpperCase() +
                      status.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-gray-700">
              Showing {filteredOrders.length} of {orders.length} orders
            </p>

            <button
              onClick={clearFilters}
              disabled={!searchTerm && statusFilter === "all"}
              className="rounded-lg border border-gray-400 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Clear Filters
            </button>
          </div>

          {loading ? (
            <p className="py-8 text-center text-gray-600">
              Loading orders...
            </p>
          ) : orders.length === 0 ? (
            <p className="py-8 text-center text-gray-600">
              No orders found yet. Create your first order!
            </p>
          ) : filteredOrders.length === 0 ? (
            <p className="py-8 text-center text-gray-600">
              No matching orders found. Try changing your search or filters.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-900">
                <thead className="bg-gray-100 text-gray-800">
                  <tr>
                    <th className="p-3">Order ID</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Total</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Update Status</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="border-t border-gray-200"
                    >
                      <td className="p-3 font-medium">
                        {order.id.slice(0, 8)}
                      </td>

                      <td className="p-3">
                        {getCustomerName(order.customer_id)}
                      </td>

                      <td className="p-3">
                        {new Date(
                          order.created_at
                        ).toLocaleDateString("en-IN")}
                      </td>

                      <td className="p-3 font-medium">
                        ₹{Number(order.total).toFixed(2)}
                      </td>

                      <td className="p-3">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${getStatusStyle(order.status)}`}
                        >
                          {order.status}
                        </span>
                      </td>

                      <td className="p-3">
                        <select
                          value={order.status}
                          disabled={
                            updatingId === order.id ||
                            order.status === "cancelled"
                          }
                          onChange={(e) =>
                            updateStatus(
                              order.id,
                              e.target.value
                            )
                          }
                          className="rounded-lg border border-gray-400 bg-white p-2 text-gray-900 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
                        >
                          {statuses.map((status) => (
                            <option
                              key={status}
                              value={status}
                            >
                              {status.charAt(0).toUpperCase() +
                                status.slice(1)}
                            </option>
                          ))}
                        </select>

                        {order.status === "cancelled" && (
                          <p className="mt-1 text-xs text-red-600">
                            This order is permanently cancelled.
                          </p>
                        )}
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
