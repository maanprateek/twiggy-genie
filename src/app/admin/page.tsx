"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
}

interface Order {
  id: string;
  customer: string;
  totalInr: number;
  status: string;
  createdAt: string;
}

export default function AdminPage() {
  const router = useRouter();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Restaurant form
  const [rName, setRName] = useState("");
  const [rCity, setRCity] = useState("Jaipur");
  const [rCuisine, setRCuisine] = useState("");
  const [rRating, setRRating] = useState("4.5");
  const [savingRestaurant, setSavingRestaurant] = useState(false);

  // Dish form
  const [dName, setDName] = useState("");
  const [dPrice, setDPrice] = useState("");
  const [dRestaurantId, setDRestaurantId] = useState("");
  const [dIsVeg, setDIsVeg] = useState(true);
  const [savingDish, setSavingDish] = useState(false);

  async function loadData() {
    try {
      const [rRes, oRes] = await Promise.all([
        fetch("/api/restaurants", { cache: "no-store" }),
        fetch("/api/orders", { cache: "no-store" }),
      ]);
      if (rRes.ok) {
        const rData = (await rRes.json()) as Restaurant[];
        setRestaurants(rData);
        if (rData.length > 0 && !dRestaurantId) {
          setDRestaurantId(rData[0].id);
        }
      }
      if (oRes.ok) {
        const oData = (await oRes.json()) as Order[];
        setOrders(oData);
      }
    } catch {
      setBanner({ type: "error", text: "Failed to load admin data." });
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function handleCreateRestaurant(e: React.FormEvent) {
    e.preventDefault();
    setSavingRestaurant(true);
    setBanner(null);
    try {
      const res = await fetch("/api/restaurants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: rName,
          city: rCity,
          cuisine: rCuisine,
          rating: Number(rRating),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create restaurant");
      setRName("");
      setRCuisine("");
      setBanner({ type: "success", text: `Restaurant "${data.name}" added.` });
      await loadData();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Error creating restaurant",
      });
    } finally {
      setSavingRestaurant(false);
    }
  }

  async function handleCreateDish(e: React.FormEvent) {
    e.preventDefault();
    setSavingDish(true);
    setBanner(null);
    try {
      const res = await fetch("/api/dishes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: dName,
          priceInr: Number(dPrice),
          restaurantId: dRestaurantId,
          isVeg: dIsVeg,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add dish");
      setDName("");
      setDPrice("");
      setBanner({ type: "success", text: `Dish "${data.name}" added.` });
      await loadData();
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Error adding dish",
      });
    } finally {
      setSavingDish(false);
    }
  }

  async function handleStatusChange(orderId: string, status: string) {
    setBanner(null);
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status");
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: data.status } : o))
      );
      setBanner({
        type: "success",
        text: `Order #${orderId.slice(-6).toUpperCase()} updated to ${data.status}.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update order",
      });
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 text-white font-bold"
            >
              TG
            </Link>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Admin Console</h1>
              <p className="text-xs text-slate-500">
                Manage restaurants, dishes & live orders
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              Menu
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 transition"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
        {banner && (
          <div
            className={`rounded-xl border p-3.5 text-sm font-medium ${
              banner.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {banner.text}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Add Restaurant */}
          <form
            onSubmit={handleCreateRestaurant}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">
              Add Restaurant
            </h2>
            <input
              type="text"
              required
              value={rName}
              onChange={(e) => setRName(e.target.value)}
              placeholder="Restaurant Name"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={rCity}
                onChange={(e) => setRCity(e.target.value)}
                placeholder="City"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
              <input
                type="number"
                step="0.1"
                min="1"
                max="5"
                value={rRating}
                onChange={(e) => setRRating(e.target.value)}
                placeholder="Rating (1-5)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>
            <input
              type="text"
              required
              value={rCuisine}
              onChange={(e) => setRCuisine(e.target.value)}
              placeholder="Cuisine (e.g. North Indian, Italian)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingRestaurant}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition"
            >
              {savingRestaurant ? "Saving..." : "Create Restaurant"}
            </button>
          </form>

          {/* Add Dish */}
          <form
            onSubmit={handleCreateDish}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">Add Dish</h2>
            <select
              value={dRestaurantId}
              onChange={(e) => setDRestaurantId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.city})
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={dName}
              onChange={(e) => setDName(e.target.value)}
              placeholder="Dish Name"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
            />
            <div className="flex items-center gap-3">
              <input
                type="number"
                required
                min="1"
                value={dPrice}
                onChange={(e) => setDPrice(e.target.value)}
                placeholder="Price (INR)"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={dIsVeg}
                  onChange={(e) => setDIsVeg(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                Veg
              </label>
            </div>
            <button
              type="submit"
              disabled={savingDish || restaurants.length === 0}
              className="w-full rounded-xl bg-orange-500 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50 transition"
            >
              {savingDish ? "Adding..." : "Add Dish"}
            </button>
          </form>
        </div>

        {/* Order Management */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-4">
            Recent Orders ({orders.length})
          </h2>
          {orders.length === 0 ? (
            <p className="text-sm text-slate-500">No orders yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {orders.slice(0, 15).map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      #{order.id.slice(-6).toUpperCase()} • {order.customer}
                    </p>
                    <p className="text-xs text-slate-500">
                      ₹{order.totalInr} • {new Date(order.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <select
                    value={order.status}
                    onChange={(e) => handleStatusChange(order.id, e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="PREPARING">PREPARING</option>
                    <option value="DELIVERED">DELIVERED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
