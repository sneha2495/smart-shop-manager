
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  name: string;
  description: string | null;
  sku: string | null;
  price: number;
  stock: number;
  category: string | null;
  image_url: string | null;
  low_stock_limit: number | null;
  is_active: boolean;
};

export default function ProductsPage() {
  const [supabase] = useState(() => createClient());

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const [currentImageUrl, setCurrentImageUrl] = useState("");

  const [form, setForm] = useState({
    name: "",
    description: "",
    sku: "",
    price: "",
    stock: "",
    category: "",
    low_stock_limit: "5",
  });

  async function loadProducts() {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setError(error.message);
    } else {
      setProducts((data ?? []) as Product[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadProducts();
  }, []);

  function resetForm() {
    setForm({
      name: "",
      description: "",
      sku: "",
      price: "",
      stock: "",
      category: "",
      low_stock_limit: "5",
    });

    setEditingId(null);
    setImageFile(null);
    setImagePreview("");
    setCurrentImageUrl("");
  }

  function handleImageChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];

    if (!file) return;

    setError("");

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(file.type)) {
      setError("Please select a JPG, PNG or WEBP image.");
      e.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image size must be less than 5 MB.");
      e.target.value = "";
      return;
    }

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  }

  async function uploadProductImage() {
    if (!imageFile) return currentImageUrl || null;

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;

    if (!user) {
      throw new Error("Please log in again before uploading an image.");
    }

    const extension = imageFile.name.split(".").pop()?.toLowerCase();

    if (!extension) {
      throw new Error("Invalid image file.");
    }

    const filePath = `${user.id}/${crypto.randomUUID()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from("product-images")
      .upload(filePath, imageFile, {
        cacheControl: "3600",
        upsert: false,
        contentType: imageFile.type,
      });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage
      .from("product-images")
      .getPublicUrl(filePath);

    return data.publicUrl;
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setSaving(true);
    setError("");

    try {
      if (
        !form.name.trim() ||
        form.price === "" ||
        form.stock === ""
      ) {
        throw new Error("Please fill in all required fields.");
      }

      const price = Number(form.price);
      const stock = Number(form.stock);
      const lowStockLimit = Number(form.low_stock_limit);

      if (
        !Number.isFinite(price) ||
        !Number.isFinite(stock) ||
        !Number.isFinite(lowStockLimit) ||
        price < 0 ||
        stock < 0 ||
        lowStockLimit < 0
      ) {
        throw new Error("Please enter valid non-negative numbers.");
      }

      const imageUrl = await uploadProductImage();

      const productData = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        sku: form.sku.trim() || null,
        price,
        stock,
        category: form.category.trim() || null,
        low_stock_limit: lowStockLimit,
        image_url: imageUrl,
      };

      const result = editingId
        ? await supabase
            .from("products")
            .update(productData)
            .eq("id", editingId)
        : await supabase
            .from("products")
            .insert(productData);

      if (result.error) throw result.error;

      resetForm();
      await loadProducts();
    } catch (err: unknown) {
      console.error("Product save error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to save product."
      );
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(product: Product) {
    setEditingId(product.id);

    setForm({
      name: product.name,
      description: product.description ?? "",
      sku: product.sku ?? "",
      price: String(product.price),
      stock: String(product.stock),
      category: product.category ?? "",
      low_stock_limit: String(product.low_stock_limit ?? 5),
    });

    setCurrentImageUrl(product.image_url ?? "");
    setImageFile(null);
    setImagePreview(product.image_url ?? "");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this product?"
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", id);

    if (error) {
      setError(error.message);
    } else {
      await loadProducts();
    }
  }

  const inputClass =
    "w-full rounded-lg border border-gray-400 bg-white p-3 text-gray-900 placeholder:text-gray-600 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100";

  return (
    <main className="min-h-screen bg-gray-100 p-5 md:p-8">
      <div className="mx-auto max-w-7xl">

        {/* Header */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Products Management
            </h1>

            <p className="mt-2 text-gray-700">
              Manage your shop products and inventory.
            </p>
          </div>

          <Link
            href="/dashboard"
            className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
          >
            Back to Dashboard
          </Link>
        </div>

        {/* Add / Edit Product Form */}
        <section className="mb-8 rounded-xl border border-gray-300 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-semibold text-gray-900">
            {editingId ? "Edit Product" : "Add New Product"}
          </h2>

          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 gap-4 md:grid-cols-2"
          >
            <input
              required
              placeholder="Product Name"
              value={form.name}
              onChange={(e) =>
                setForm({ ...form, name: e.target.value })
              }
              className={inputClass}
            />

            <input
              placeholder="SKU"
              value={form.sku}
              onChange={(e) =>
                setForm({ ...form, sku: e.target.value })
              }
              className={inputClass}
            />

            <input
              required
              type="number"
              min="0"
              step="0.01"
              placeholder="Price"
              value={form.price}
              onChange={(e) =>
                setForm({ ...form, price: e.target.value })
              }
              className={inputClass}
            />

            <input
              required
              type="number"
              min="0"
              step="1"
              placeholder="Stock Quantity"
              value={form.stock}
              onChange={(e) =>
                setForm({ ...form, stock: e.target.value })
              }
              className={inputClass}
            />

            <input
              placeholder="Category"
              value={form.category}
              onChange={(e) =>
                setForm({ ...form, category: e.target.value })
              }
              className={inputClass}
            />

            <input
              required
              type="number"
              min="0"
              step="1"
              placeholder="Low Stock Limit"
              value={form.low_stock_limit}
              onChange={(e) =>
                setForm({ ...form, low_stock_limit: e.target.value })
              }
              className={inputClass}
            />

            <textarea
              placeholder="Product Description"
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className={`${inputClass} md:col-span-2`}
              rows={3}
            />

            {/* Image Upload */}
            <div className="rounded-lg border border-gray-300 bg-gray-50 p-4 md:col-span-2">
              <label className="mb-3 block font-semibold text-gray-900">
                Product Image
              </label>

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
                className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900"
              />

              <p className="mt-2 text-xs text-gray-600">
                Supported formats: JPG, PNG and WEBP. Maximum size: 5 MB.
              </p>

              {imagePreview && (
                <div className="mt-4">
                  <p className="mb-2 text-sm font-medium text-gray-700">
                    Image Preview
                  </p>

                  <img
                    src={imagePreview}
                    alt="Product preview"
                    className="h-40 w-40 rounded-lg border border-gray-300 bg-white object-cover"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      setImageFile(null);
                      setImagePreview("");
                      setCurrentImageUrl("");
                    }}
                    className="mt-2 block text-sm font-medium text-red-600 hover:underline"
                  >
                    Remove Image
                  </button>
                </div>
              )}
            </div>

            {/* Buttons */}
            <div className="flex gap-3 md:col-span-2">
              <button
                disabled={saving}
                type="submit"
                className="rounded-lg bg-blue-600 px-6 py-3 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Product"
                    : "Add Product"}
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

        {/* Error Message */}
        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* Products Table */}
        <section className="rounded-xl border border-gray-300 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-900">
              All Products ({products.length})
            </h2>

            <button
              onClick={loadProducts}
              disabled={loading}
              className="rounded-lg border border-gray-400 px-4 py-2 text-gray-900 hover:bg-gray-100 disabled:opacity-50"
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <p className="py-8 text-center text-gray-700">
              Loading products...
            </p>
          ) : products.length === 0 ? (
            <p className="py-8 text-center text-gray-700">
              No products found. Add your first product above.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-900">
                <thead className="bg-gray-100 text-gray-800">
                  <tr>
                    <th className="p-3">Image</th>
                    <th className="p-3">Product</th>
                    <th className="p-3">SKU</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Price</th>
                    <th className="p-3">Stock</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {products.map((product) => (
                    <tr key={product.id} className="border-t border-gray-200">
                      <td className="p-3">
                        {product.image_url ? (
                          <img
                            src={product.image_url}
                            alt={product.name}
                            className="h-14 w-14 rounded-lg border border-gray-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-gray-100 text-2xl">
                            📦
                          </div>
                        )}
                      </td>

                      <td className="p-3 font-medium">
                        {product.name}
                      </td>

                      <td className="p-3">
                        {product.sku ?? "—"}
                      </td>

                      <td className="p-3">
                        {product.category ?? "—"}
                      </td>

                      <td className="p-3">
                        ₹{Number(product.price).toFixed(2)}
                      </td>

                      <td className="p-3">
                        <span
                          className={
                            product.stock <= (product.low_stock_limit ?? 5)
                              ? "font-semibold text-red-600"
                              : "font-semibold text-green-700"
                          }
                        >
                          {product.stock}
                        </span>
                      </td>

                      <td className="space-x-2 whitespace-nowrap p-3">
                        <button
                          onClick={() => handleEdit(product)}
                          className="font-medium text-blue-700 hover:underline"
                        >
                          Edit
                        </button>

                        <button
                          onClick={() => handleDelete(product.id)}
                          className="font-medium text-red-700 hover:underline"
                        >
                          Delete
                        </button>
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
