
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

type Product = {
  id: string;
  name: string;
  category: string | null;
  price: number;
  stock: number;
  low_stock_limit: number;
  created_at: string;
};

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  telegram_id: string | null;
  created_at: string;
};

type Order = {
  id: string;
  total: number;
  status: string;
  created_at: string;
  customer_id: string | null;
};

type ReportType = "sales" | "products" | "customers" | "orders";
type DatePreset = "all" | "today" | "week" | "month" | "year" | "custom";

const menuItems = [
  { name: "Overview", icon: "🏠", href: "/dashboard" },
  { name: "Products", icon: "📦", href: "/products" },
  { name: "Inventory", icon: "📊", href: "/inventory" },
  { name: "Orders", icon: "🛒", href: "/orders" },
  { name: "Customers", icon: "👥", href: "/customers" },
  { name: "Analytics", icon: "📈", href: "/analytics" },
  { name: "Reports", icon: "📄", href: "/reports" },
  { name: "Settings", icon: "⚙️", href: "/settings" },
];

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getPresetDates(preset: DatePreset) {
  const today = new Date();
  const end = toDateInputValue(today);
  const startDate = new Date(today);

  if (preset === "today") {
    return { start: end, end };
  }

  if (preset === "week") {
    const day = today.getDay();
    const mondayOffset = day === 0 ? -6 : 1 - day;
    startDate.setDate(today.getDate() + mondayOffset);
    return { start: toDateInputValue(startDate), end };
  }

  if (preset === "month") {
    startDate.setDate(1);
    return { start: toDateInputValue(startDate), end };
  }

  if (preset === "year") {
    startDate.setMonth(0, 1);
    return { start: toDateInputValue(startDate), end };
  }

  return { start: "", end: "" };
}

export default function ReportsPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState("");
  const [error, setError] = useState("");
  const [currency, setCurrency] = useState("INR");

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [preset, setPreset] = useState<DatePreset>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const [
      settingsResult,
      productsResult,
      customersResult,
      ordersResult,
    ] = await Promise.all([
      supabase
        .from("shop_settings")
        .select("currency")
        .eq("user_id", user.id)
        .maybeSingle(),

      supabase
        .from("products")
        .select("id, name, category, price, stock, low_stock_limit, created_at")
        .order("created_at", { ascending: false }),

      supabase
        .from("customers")
        .select("id, name, phone, telegram_id, created_at")
        .order("created_at", { ascending: false }),

      supabase
        .from("orders")
        .select("id, total, status, created_at, customer_id")
        .order("created_at", { ascending: false }),
    ]);

    const firstError =
      productsResult.error ||
      customersResult.error ||
      ordersResult.error;

    if (firstError) {
      setError(firstError.message);
      setLoading(false);
      return;
    }

    setCurrency(settingsResult.data?.currency || "INR");
    setProducts((productsResult.data || []) as Product[]);
    setCustomers((customersResult.data || []) as Customer[]);
    setOrders((ordersResult.data || []) as Order[]);

    setLoading(false);
  }, [router, supabase]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const formatMoney = (amount: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);

  const isWithinDateRange = (dateValue: string) => {
    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) return false;

    if (startDate) {
      const start = new Date(`${startDate}T00:00:00`);
      if (date < start) return false;
    }

    if (endDate) {
      const end = new Date(`${endDate}T23:59:59.999`);
      if (date > end) return false;
    }

    return true;
  };

  const filteredOrders = orders.filter((order) =>
    isWithinDateRange(order.created_at)
  );

  const filteredProducts = products.filter((product) =>
    isWithinDateRange(product.created_at)
  );

  const filteredCustomers = customers.filter((customer) =>
    isWithinDateRange(customer.created_at)
  );

  const handlePresetChange = (value: DatePreset) => {
    setPreset(value);

    if (value === "all") {
      setStartDate("");
      setEndDate("");
      return;
    }

    if (value === "custom") return;

    const dates = getPresetDates(value);
    setStartDate(dates.start);
    setEndDate(dates.end);
  };

  const reportData = (type: ReportType) => {
    if (type === "sales") {
      const deliveredOrders = filteredOrders.filter(
        (order) => order.status?.toLowerCase() === "delivered"
      );

      return {
        title: "Sales Report",
        headers: ["Order ID", "Date", "Status", "Revenue"],
        rows: deliveredOrders.map((order) => [
          order.id,
          new Date(order.created_at).toLocaleDateString("en-IN"),
          order.status,
          Number(order.total || 0),
        ]),
      };
    }

    if (type === "products") {
      return {
        title: "Product Inventory Report",
        headers: [
          "Product ID",
          "Product Name",
          "Category",
          "Price",
          "Stock",
          "Low Stock Limit",
        ],
        rows: filteredProducts.map((product) => [
          product.id,
          product.name,
          product.category || "Uncategorized",
          Number(product.price || 0),
          Number(product.stock || 0),
          Number(product.low_stock_limit || 0),
        ]),
      };
    }

    if (type === "customers") {
      return {
        title: "Customer Report",
        headers: ["Customer ID", "Name", "Phone", "Telegram ID"],
        rows: filteredCustomers.map((customer) => [
          customer.id,
          customer.name,
          customer.phone || "Not provided",
          customer.telegram_id || "Not provided",
        ]),
      };
    }

    return {
      title: "Order Report",
      headers: ["Order ID", "Customer ID", "Date", "Status", "Total"],
      rows: filteredOrders.map((order) => [
        order.id,
        order.customer_id || "Not assigned",
        new Date(order.created_at).toLocaleDateString("en-IN"),
        order.status,
        Number(order.total || 0),
      ]),
    };
  };

  const exportExcel = (type: ReportType) => {
    try {
      setExporting(`${type}-excel`);
      setError("");

      const report = reportData(type);
      const worksheet = XLSX.utils.aoa_to_sheet([
        report.headers,
        ...report.rows,
      ]);

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Report");

      XLSX.writeFile(
        workbook,
        `${type}-report-${new Date().toISOString().slice(0, 10)}.xlsx`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Excel export failed."
      );
    } finally {
      setExporting("");
    }
  };

  const exportPDF = (type: ReportType) => {
    try {
      setExporting(`${type}-pdf`);
      setError("");

      const report = reportData(type);
      const doc = new jsPDF();

      doc.setFontSize(20);
      doc.text("Smart Shop Manager", 14, 18);

      doc.setFontSize(14);
      doc.text(report.title, 14, 29);

      doc.setFontSize(9);
      doc.text(
        `Period: ${startDate || "All dates"} to ${endDate || "All dates"}`,
        14,
        37
      );

      autoTable(doc, {
        head: [report.headers],
        body: report.rows.map((row) =>
          row.map((value) => String(value))
        ),
        startY: 44,
        theme: "grid",
        styles: {
          fontSize: 8,
          cellPadding: 3,
        },
        headStyles: {
          fillColor: [37, 99, 235],
        },
      });

      doc.save(
        `${type}-report-${new Date().toISOString().slice(0, 10)}.pdf`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "PDF export failed."
      );
    } finally {
      setExporting("");
    }
  };

  const reports = [
    {
      type: "sales" as const,
      icon: "💰",
      title: "Sales Report",
      description: "Export delivered-order sales and revenue details.",
      count: filteredOrders.filter(
        (order) => order.status?.toLowerCase() === "delivered"
      ).length,
      unit: "Delivered orders",
    },
    {
      type: "products" as const,
      icon: "📦",
      title: "Inventory Report",
      description: "Export products, prices and available stock.",
      count: filteredProducts.length,
      unit: "Products",
    },
    {
      type: "customers" as const,
      icon: "👥",
      title: "Customer Report",
      description: "Export customers registered within this period.",
      count: filteredCustomers.length,
      unit: "Customers",
    },
    {
      type: "orders" as const,
      icon: "🛒",
      title: "Order Report",
      description: "Export orders, dates, statuses and totals.",
      count: filteredOrders.length,
      unit: "Orders",
    },
  ];

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading reports...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 flex">
      <aside className="hidden md:flex w-64 bg-slate-900 text-white flex-col">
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
                item.name === "Reports"
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              <span>{item.icon}</span>
              <span>{item.name}</span>
            </Link>
          ))}
        </nav>

        <button
          onClick={async () => {
            await supabase.auth.signOut();
            router.replace("/login");
          }}
          className="p-5 text-left text-red-300 hover:bg-slate-800"
        >
          🚪 Logout
        </button>
      </aside>

      <main className="flex-1 min-w-0">
        <header className="bg-white shadow-sm px-5 md:px-8 py-5 flex justify-between items-center gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">
              Reports & Export
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Generate and download your shop reports.
            </p>
          </div>

          <button
            onClick={loadReports}
            className="bg-blue-50 text-blue-700 px-4 py-2 rounded-lg text-sm font-semibold"
          >
            ↻ Refresh
          </button>
        </header>

        <div className="p-5 md:p-8">
          {error && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl">
              {error}
            </div>
          )}

          {/* Date filters */}
          <section className="bg-white rounded-2xl shadow-sm p-6 mb-8">
            <h3 className="text-lg font-bold text-gray-800">
              Filter Reports by Date
            </h3>

            <p className="text-sm text-gray-500 mt-1 mb-5">
              Select a period to filter orders, products and customers
              by their creation date.
            </p>

            <div className="flex flex-wrap gap-2 mb-5">
              {[
                { value: "all", label: "All Time" },
                { value: "today", label: "Today" },
                { value: "week", label: "This Week" },
                { value: "month", label: "This Month" },
                { value: "year", label: "This Year" },
                { value: "custom", label: "Custom Range" },
              ].map((option) => (
                <button
                  key={option.value}
                  onClick={() =>
                    handlePresetChange(option.value as DatePreset)
                  }
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                    preset === option.value
                      ? "bg-blue-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    setPreset("custom");
                  }}
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  End Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(event) => {
                    setEndDate(event.target.value);
                    setPreset("custom");
                  }}
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <p className="text-xs text-gray-500 mt-4">
              {startDate || endDate
                ? `Selected period: ${startDate || "Beginning"} to ${endDate || "Today"}`
                : "Showing records from all available dates."}
            </p>
          </section>

          {/* Summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
            {reports.map((report) => (
              <div
                key={report.type}
                className="bg-white p-5 rounded-2xl shadow-sm"
              >
                <p className="text-3xl mb-3">{report.icon}</p>
                <p className="text-2xl font-bold text-gray-800">
                  {report.count}
                </p>
                <p className="text-sm text-gray-500">
                  {report.unit}
                </p>
              </div>
            ))}
          </div>

          {/* Report cards */}
          <div className="mb-6">
            <h3 className="text-xl font-bold text-gray-800">
              Available Reports
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              Select PDF or Excel to download filtered records.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {reports.map((report) => (
              <div
                key={report.type}
                className="bg-white rounded-2xl shadow-sm p-6"
              >
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-xl bg-blue-50 flex items-center justify-center text-3xl">
                    {report.icon}
                  </div>

                  <div className="flex-1">
                    <h4 className="text-lg font-bold text-gray-800">
                      {report.title}
                    </h4>
                    <p className="text-sm text-gray-500 mt-1">
                      {report.description}
                    </p>
                    <p className="text-sm font-semibold text-blue-600 mt-2">
                      {report.count} {report.unit}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 mt-6">
                  <button
                    onClick={() => exportPDF(report.type)}
                    disabled={exporting !== ""}
                    className="flex-1 min-w-28 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white px-4 py-3 rounded-lg font-semibold text-sm"
                  >
                    {exporting === `${report.type}-pdf`
                      ? "Generating..."
                      : "📄 Download PDF"}
                  </button>

                  <button
                    onClick={() => exportExcel(report.type)}
                    disabled={exporting !== ""}
                    className="flex-1 min-w-28 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white px-4 py-3 rounded-lg font-semibold text-sm"
                  >
                    {exporting === `${report.type}-excel`
                      ? "Generating..."
                      : "📊 Download Excel"}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 bg-blue-50 border border-blue-100 rounded-xl p-5">
            <h4 className="font-bold text-blue-900">
              Report Information
            </h4>
            <p className="text-sm text-blue-800 mt-2">
              Sales reports include delivered orders only. Order
              reports include all order statuses. Product and customer
              reports use their creation dates for filtering.
            </p>
            <p className="text-xs text-blue-700 mt-2">
              Exported files are generated in your browser. Keep
              customer information private when sharing reports.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
