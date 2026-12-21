"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";

interface Dish {
  id: string;
  name: string;
  priceInr: number;
  isVeg: boolean;
  restaurantId: string;
}

interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  dishes: Dish[];
}

interface CartItem {
  dishId: string;
  name: string;
  priceInr: number;
  isVeg: boolean;
  restaurantName: string;
  quantity: number;
}

interface GenieAddItem {
  dishId: string;
  name: string;
  priceInr: number;
  isVeg: boolean;
  restaurantId: string;
  restaurantName: string;
  quantity: number;
}

export default function PosMarketplace() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [selectedCuisine, setSelectedCuisine] = useState("All");

  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderBanner, setOrderBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [genieInput, setGenieInput] = useState("");
  const [genieLoading, setGenieLoading] = useState(false);
  const [genieReply, setGenieReply] = useState<string | null>(null);
  const [genieMatches, setGenieMatches] = useState<Restaurant[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const res = await fetch("/api/restaurants", { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to load menu");
        const data = (await res.json()) as Restaurant[];
        if (active) {
          setRestaurants(data);
          setFetchError(null);
        }
      } catch (err) {
        if (active) {
          setFetchError(err instanceof Error ? err.message : "Failed to load menu");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const cuisines = useMemo(() => {
    const set = new Set<string>(["All"]);
    for (const r of restaurants) {
      if (r.cuisine) set.add(r.cuisine);
    }
    return Array.from(set);
  }, [restaurants]);

  const filteredRestaurants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return restaurants
      .filter((r) => selectedCuisine === "All" || r.cuisine === selectedCuisine)
      .map((r) => {
        const rMatches =
          !q ||
          r.name.toLowerCase().includes(q) ||
          r.cuisine.toLowerCase().includes(q) ||
          r.city.toLowerCase().includes(q);

        const dishes = r.dishes.filter((d) => {
          if (vegOnly && !d.isVeg) return false;
          if (!q) return true;
          return rMatches || d.name.toLowerCase().includes(q);
        });

        return { ...r, dishes };
      })
      .filter((r) => r.dishes.length > 0);
  }, [restaurants, search, vegOnly, selectedCuisine]);

  function addToCart(dish: Dish, restaurantName: string, qty = 1) {
    setCart((prev) => {
      const existing = prev.find((item) => item.dishId === dish.id);
      if (existing) {
        return prev.map((item) =>
          item.dishId === dish.id
            ? { ...item, quantity: item.quantity + qty }
            : item
        );
      }
      return [
        ...prev,
        {
          dishId: dish.id,
          name: dish.name,
          priceInr: dish.priceInr,
          isVeg: dish.isVeg,
          restaurantName,
          quantity: qty,
        },
      ];
    });
  }

  function updateQuantity(dishId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) =>
          item.dishId === dishId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  function removeFromCart(dishId: string) {
    setCart((prev) => prev.filter((item) => item.dishId !== dishId));
  }

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.priceInr * item.quantity, 0),
    [cart]
  );
  const tax = Math.round(subtotal * 0.05);
  const grandTotal = subtotal + tax;
  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  async function handleConfirmOrder(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) {
      setOrderBanner({ type: "error", text: "Your cart is empty." });
      return;
    }
    if (!customerName.trim() || customerName.trim().length < 2) {
      setOrderBanner({
        type: "error",
        text: "Please enter your name (at least 2 characters).",
      });
      return;
    }

    try {
      setSubmittingOrder(true);
      setOrderBanner(null);
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: customerName.trim(),
          items: cart.map((c) => ({ dishId: c.dishId, quantity: c.quantity })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to place order");
      }

      setCart([]);
      setCustomerName("");
      setOrderBanner({
        type: "success",
        text: `Order #${String(data.id).slice(-6).toUpperCase()} placed! Total ₹${data.totalInr}.`,
      });
    } catch (err) {
      setOrderBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Order failed.",
      });
    } finally {
      setSubmittingOrder(false);
    }
  }

  async function handleAskGenie(e: React.FormEvent) {
    e.preventDefault();
    const prompt = genieInput.trim();
    if (!prompt || genieLoading) return;

    try {
      setGenieLoading(true);
      const res = await fetch("/api/genie", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: prompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Genie could not respond.");
      }

      setGenieReply(data.reply);
      setGenieMatches(Array.isArray(data.matchedRestaurants) ? data.matchedRestaurants : []);
      setGenieInput("");

      if (Array.isArray(data.addItems) && data.addItems.length > 0) {
        for (const item of data.addItems as GenieAddItem[]) {
          addToCart(
            {
              id: item.dishId,
              name: item.name,
              priceInr: item.priceInr,
              isVeg: item.isVeg,
              restaurantId: item.restaurantId,
            },
            item.restaurantName,
            item.quantity || 1
          );
        }
      }
    } catch (err) {
      setGenieReply(
        err instanceof Error ? err.message : "Genie encountered an error."
      );
    } finally {
      setGenieLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-28">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 text-white font-bold shadow-sm">
              TG
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                Twiggy Genie
              </h1>
              <p className="text-xs text-slate-500">
                AI-Powered Food Marketplace & POS
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/orders"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              Orders
            </Link>
            <Link
              href="/admin"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 transition"
            >
              Admin
            </Link>
          </nav>
        </div>
      </header>

      {/* Main 2-Column POS Layout */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left Column: Search, Filters & Restaurant/Dish Grid */}
        <section className="lg:col-span-8 space-y-5">
          {/* Search & Filter Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <svg
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 104.5 4.5a7.5 7.5 0 0012.15 12.15z"
                  />
                </svg>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search restaurants, dishes, or cuisines..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setVegOnly((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
                  vegOnly
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    vegOnly ? "bg-emerald-600" : "bg-slate-400"
                  }`}
                />
                Veg Only
              </button>
            </div>

            {/* Cuisine Chips */}
            <div className="flex flex-wrap gap-2">
              {cuisines.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSelectedCuisine(c)}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                    selectedCuisine === c
                      ? "bg-orange-500 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Loading Skeletons */}
          {loading && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
                >
                  <div className="h-5 w-2/3 rounded bg-slate-200" />
                  <div className="h-4 w-1/3 rounded bg-slate-100" />
                  <div className="space-y-2 pt-2">
                    <div className="h-12 rounded-xl bg-slate-100" />
                    <div className="h-12 rounded-xl bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Error State */}
          {!loading && fetchError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
              {fetchError}
            </div>
          )}

          {/* Empty State */}
          {!loading && !fetchError && filteredRestaurants.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-base font-semibold text-slate-800">
                No matching dishes found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try clearing your search, switching off Veg Only, or asking Twiggy Genie below.
              </p>
            </div>
          )}

          {/* Restaurant & Dish Cards */}
          {!loading && !fetchError && filteredRestaurants.length > 0 && (
            <div className="space-y-5">
              {filteredRestaurants.map((restaurant) => (
                <div
                  key={restaurant.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                        <svg
                          className="h-6 w-6"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.8}
                            d="M12 6v6l4 2m6-2a10 10 0 11-20 0 10 10 0 0120 0z"
                          />
                        </svg>
                      </div>
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">
                          {restaurant.name}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {restaurant.cuisine} • {restaurant.city}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 border border-amber-200">
                      ★ {restaurant.rating.toFixed(1)}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {restaurant.dishes.map((dish) => {
                      const inCart = cart.find((c) => c.dishId === dish.id);
                      return (
                        <div
                          key={dish.id}
                          className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3 hover:border-orange-200 hover:bg-orange-50/30 transition"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-2">
                              <span
                                title={dish.isVeg ? "Veg" : "Non-Veg"}
                                className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
                                  dish.isVeg ? "bg-emerald-600" : "bg-red-600"
                                }`}
                              />
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {dish.name}
                              </p>
                            </div>
                            <p className="mt-0.5 text-xs font-medium text-slate-600">
                              ₹{dish.priceInr}
                            </p>
                          </div>

                          {inCart ? (
                            <div className="flex items-center gap-1.5 rounded-lg border border-orange-200 bg-white px-1.5 py-1">
                              <button
                                type="button"
                                onClick={() => updateQuantity(dish.id, -1)}
                                className="h-6 w-6 rounded text-sm font-bold text-orange-600 hover:bg-orange-50"
                              >
                                -
                              </button>
                              <span className="min-w-[1.25rem] text-center text-xs font-bold text-slate-900">
                                {inCart.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateQuantity(dish.id, 1)}
                                className="h-6 w-6 rounded text-sm font-bold text-orange-600 hover:bg-orange-50"
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => addToCart(dish, restaurant.name)}
                              className="shrink-0 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600 transition"
                            >
                              + Add
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right Column: Sticky Order Summary Panel */}
        <aside className="lg:col-span-4">
          <div className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Order Summary
              </h2>
              <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-semibold text-orange-700">
                {totalItems} {totalItems === 1 ? "item" : "items"}
              </span>
            </div>

            {orderBanner && (
              <div
                className={`mt-3 rounded-xl border p-3 text-xs font-medium ${
                  orderBanner.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                {orderBanner.text}{" "}
                {orderBanner.type === "success" && (
                  <Link href="/orders" className="underline font-semibold ml-1">
                    View Orders
                  </Link>
                )}
              </div>
            )}

            {cart.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Your cart is empty. Add dishes from the menu or ask Twiggy Genie!
              </div>
            ) : (
              <div className="mt-4 space-y-3 max-h-72 overflow-y-auto pr-1">
                {cart.map((item) => (
                  <div
                    key={item.dishId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.restaurantName} • ₹{item.priceInr}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.dishId, -1)}
                        className="h-6 w-6 rounded border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        -
                      </button>
                      <span className="min-w-[1.25rem] text-center text-xs font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.dishId, 1)}
                        className="h-6 w-6 rounded border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.dishId)}
                        title="Remove item"
                        className="ml-1 text-xs font-semibold text-red-500 hover:text-red-700"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>₹{subtotal}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>GST (5%)</span>
                <span>₹{tax}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-1">
                <span>Total (INR)</span>
                <span>₹{grandTotal}</span>
              </div>
            </div>

            <form onSubmit={handleConfirmOrder} className="mt-4 space-y-3">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer Name"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={submittingOrder || cart.length === 0}
                className="w-full rounded-xl bg-orange-500 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50 transition"
              >
                {submittingOrder ? "Placing Order..." : "Confirm Order"}
              </button>
            </form>
          </div>
        </aside>
      </main>

      {/* Bottom-Center Floating Ask AI Bar */}
      <div className="fixed bottom-4 left-1/2 z-40 w-[94%] max-w-2xl -translate-x-1/2">
        {genieReply && (
          <div className="mb-2 rounded-2xl border border-orange-200 bg-white/95 p-3.5 shadow-lg backdrop-blur">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
                  Twiggy Genie
                </p>
                <p className="text-sm text-slate-800">{genieReply}</p>
                {genieMatches.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {genieMatches.flatMap((r) =>
                      r.dishes.slice(0, 2).map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => addToCart(d, r.name, 1)}
                          className="rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-700 hover:bg-orange-100 transition"
                        >
                          + {d.name} (₹{d.priceInr})
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setGenieReply(null)}
                className="text-xs font-semibold text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={handleAskGenie}
          className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-xs font-bold text-white">
            AI
          </div>
          <input
            type="text"
            value={genieInput}
            onChange={(e) => setGenieInput(e.target.value)}
            placeholder="What do you want to eat? (e.g. 'veg under ₹300' or 'add non-spicy paneer')"
            className="flex-1 bg-transparent px-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={genieLoading || !genieInput.trim()}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition"
          >
            {genieLoading ? "Thinking..." : "Ask AI"}
          </button>
        </form>
      </div>
    </div>
  );
}
