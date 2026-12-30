
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type ShopSettings = {
  shop_name: string;
  phone: string;
  address: string;
  currency: string;
};

export default function SettingsPage() {
  const [supabase] = useState(() => createClient());

  const [email, setEmail] = useState("");
  const [userId, setUserId] = useState("");
  const [shopName, setShopName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      setLoading(true);
      setMessage("");

      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError) throw userError;

        if (!user) {
          setMessage("Please log in to access shop settings.");
          return;
        }

        setUserId(user.id);
        setEmail(user.email ?? "");

        const { data, error } = await supabase
          .from("shop_settings")
          .select("shop_name, phone, address, currency")
          .eq("user_id", user.id)
          .maybeSingle();

        if (error) throw error;

        if (data) {
          const settings = data as ShopSettings;

          setShopName(settings.shop_name ?? "");
          setPhone(settings.phone ?? "");
          setAddress(settings.address ?? "");
        }
      } catch (err) {
        setMessage(
          err instanceof Error
            ? err.message
            : "Unable to load shop settings."
        );
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, [supabase]);

  async function saveSettings(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!userId) {
      setMessage("Please log in before saving settings.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const settings = {
        user_id: userId,
        shop_name: shopName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        currency: "INR",
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from("shop_settings")
        .upsert(settings, {
          onConflict: "user_id",
        });

      if (error) throw error;

      setMessage("Shop settings saved successfully!");
    } catch (err) {
      setMessage(
        err instanceof Error
          ? err.message
          : "Unable to save shop settings."
      );
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-gray-400 bg-white p-3 text-gray-900 placeholder:text-gray-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100";

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-100">
        <p className="text-gray-700">Loading shop settings...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-100 p-5 md:p-8">
      <div className="mx-auto max-w-4xl">

        {/* Header */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Shop Settings
            </h1>

            <p className="mt-2 text-gray-600">
              Manage your shop information.
            </p>
          </div>

          <Link
            href="/dashboard"
            className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
          >
            Back to Dashboard
          </Link>
        </div>

        {/* Settings Form */}
        <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-6 text-xl font-semibold text-gray-900">
            General Information
          </h2>

          {message && (
            <p
              role="status"
              className={`mb-5 rounded-lg p-3 ${
                message.includes("successfully")
                  ? "bg-green-50 text-green-700"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {message}
            </p>
          )}

          <form onSubmit={saveSettings} className="space-y-5">

            <div>
              <label className="mb-2 block font-medium text-gray-800">
                Shop Name
              </label>

              <input
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="Enter shop name"
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block font-medium text-gray-800">
                Shop Phone Number
              </label>

              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Enter phone number"
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block font-medium text-gray-800">
                Shop Address
              </label>

              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Enter shop address"
                rows={3}
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block font-medium text-gray-800">
                Currency
              </label>

              <input
                value="Indian Rupee (₹ INR)"
                readOnly
                className={`${inputClass} bg-gray-100`}
              />
            </div>

            <div>
              <label className="mb-2 block font-medium text-gray-800">
                Logged-in Email
              </label>

              <input
                value={email}
                readOnly
                className={`${inputClass} bg-gray-100`}
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-3">
              <button
                type="submit"
                disabled={saving || !userId}
                className="rounded-lg bg-blue-600 px-6 py-3 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Settings"}
              </button>

              <Link
                href="/dashboard"
                className="rounded-lg border border-gray-400 px-6 py-3 font-medium text-gray-800 hover:bg-gray-100"
              >
                Cancel
              </Link>
            </div>

          </form>
        </section>
      </div>
    </main>
  );
}
