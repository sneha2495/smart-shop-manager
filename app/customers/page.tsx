
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  telegram_id: string | null;
  created_at: string;
};

export default function CustomersPage() {
  const supabase = createClient();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    phone: "",
    telegram_id: "",
  });

  async function loadCustomers() {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("customers")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setError(error.message);
    } else {
      setCustomers((data ?? []) as Customer[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadCustomers();
  }, []);

  function resetForm() {
    setForm({
      name: "",
      phone: "",
      telegram_id: "",
    });
    setEditingId(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setSaving(true);
    setError("");

    const customerData = {
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      telegram_id: form.telegram_id.trim() || null,
    };

    if (!customerData.name) {
      setError("Customer name is required.");
      setSaving(false);
      return;
    }

    const result = editingId
      ? await supabase
          .from("customers")
          .update(customerData)
          .eq("id", editingId)
      : await supabase
          .from("customers")
          .insert(customerData);

    if (result.error) {
      setError(result.error.message);
    } else {
      resetForm();
      await loadCustomers();
    }

    setSaving(false);
  }

  function handleEdit(customer: Customer) {
    setEditingId(customer.id);

    setForm({
      name: customer.name,
      phone: customer.phone ?? "",
      telegram_id: customer.telegram_id ?? "",
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDelete(id: string) {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this customer?"
    );

    if (!confirmDelete) return;

    setError("");

    const { error } = await supabase
      .from("customers")
      .delete()
      .eq("id", id);

    if (error) {
      setError(error.message);
      return;
    }

    if (editingId === id) {
      resetForm();
    }

    await loadCustomers();
  }

  const filteredCustomers = customers.filter((customer) => {
    const query = search.toLowerCase();

    return (
      customer.name.toLowerCase().includes(query) ||
      (customer.phone ?? "").toLowerCase().includes(query) ||
      (customer.telegram_id ?? "").toLowerCase().includes(query)
    );
  });

  const inputClass =
    "w-full rounded-lg border border-gray-400 bg-white p-3 text-gray-900 placeholder:text-gray-600 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100";

  return (
    <main className="min-h-screen bg-gray-100 p-5 md:p-8">
      <div className="mx-auto max-w-7xl">

        {/* Header */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Customer Management
            </h1>
            <p className="mt-2 text-gray-600">
              Manage your shop customers and their information.
            </p>
          </div>

          <Link
            href="/dashboard"
            className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
          >
            Back to Dashboard
          </Link>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-5 rounded-lg bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* Customer Count */}
        <div className="mb-8 rounded-xl border bg-white p-6 shadow-sm">
          <p className="text-sm font-medium text-gray-600">
            Total Customers
          </p>
          <h2 className="mt-2 text-3xl font-bold text-blue-700">
            {customers.length}
          </h2>
        </div>

        {/* Add / Edit Customer Form */}
        <section className="mb-8 rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-semibold text-gray-900">
            {editingId ? "Edit Customer" : "Add New Customer"}
          </h2>

          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 gap-4 md:grid-cols-2"
          >
            <input
              required
              placeholder="Customer Name"
              value={form.name}
              onChange={(e) =>
                setForm({ ...form, name: e.target.value })
              }
              className={inputClass}
            />

            <input
              type="tel"
              placeholder="Phone Number"
              value={form.phone}
              onChange={(e) =>
                setForm({ ...form, phone: e.target.value })
              }
              className={inputClass}
            />

            <input
              placeholder="Telegram ID (optional)"
              value={form.telegram_id}
              onChange={(e) =>
                setForm({ ...form, telegram_id: e.target.value })
              }
              className={`${inputClass} md:col-span-2`}
            />

            <div className="flex gap-3 md:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-6 py-3 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Customer"
                    : "Add Customer"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-gray-400 px-6 py-3 text-gray-900 hover:bg-gray-100"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Customer List */}
        <section className="rounded-xl border bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-semibold text-gray-900">
              All Customers ({filteredCustomers.length})
            </h2>

            <button
              onClick={loadCustomers}
              disabled={loading}
              className="rounded-lg border border-gray-400 px-4 py-2 text-gray-900 hover:bg-gray-100 disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {/* Search */}
          <input
            type="search"
            placeholder="Search by name, phone or Telegram ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputClass} mb-5`}
          />

          {loading ? (
            <p className="py-8 text-center text-gray-600">
              Loading customers...
            </p>
          ) : filteredCustomers.length === 0 ? (
            <p className="py-8 text-center text-gray-600">
              No customers found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-900">
                <thead className="bg-gray-100 text-gray-800">
                  <tr>
                    <th className="p-3">Customer Name</th>
                    <th className="p-3">Phone</th>
                    <th className="p-3">Telegram ID</th>
                    <th className="p-3">Joined Date</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredCustomers.map((customer) => (
                    <tr
                      key={customer.id}
                      className="border-t border-gray-200"
                    >
                      <td className="p-3 font-medium">
                        {customer.name}
                      </td>

                      <td className="p-3">
                        {customer.phone || "—"}
                      </td>

                      <td className="p-3">
                        {customer.telegram_id || "—"}
                      </td>

                      <td className="p-3">
                        {customer.created_at
                          ? new Date(
                              customer.created_at
                            ).toLocaleDateString("en-IN")
                          : "—"}
                      </td>

                      <td className="p-3">
                        <div className="flex gap-3">
                          <button
                            onClick={() => handleEdit(customer)}
                            className="font-medium text-blue-700 hover:underline"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => handleDelete(customer.id)}
                            className="font-medium text-red-600 hover:underline"
                          >
                            Delete
                          </button>
                        </div>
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
