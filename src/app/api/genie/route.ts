import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getUserByBearerToken,
  searchRestaurants,
  addToCart,
  viewCart,
  previewOrder,
  placeOrder,
} from "@/lib/commerce";

interface ToolTrace {
  tool: string;
  args: Record<string, unknown>;
  status: "ok" | "blocked";
}

function parseBudget(text: string): number | null {
  const match = text.match(/(?:under|below|within|max|upto|up to|less than|<=|₹|rs\.?|inr)\s*₹?\s*(\d{2,5})/i);
  if (match && match[1]) {
    const val = Number(match[1]);
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  return null;
}

function parseEta(text: string): number | null {
  const match = text.match(/(?:in|within|under|below)\s*(\d{1,3})\s*(?:min|mins|minutes)/i);
  if (match && match[1]) {
    const val = Number(match[1]);
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  return null;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const confirmationId =
      typeof body.confirmationId === "string" ? body.confirmationId.trim() : "";

    if (!message) {
      return NextResponse.json(
        { error: "Please enter a message for Genie." },
        { status: 400 }
      );
    }

    const user =
      (await getUserByBearerToken(req.headers.get("authorization"))) ??
      (await prisma.user.findUnique({ where: { token: "demo-twiggy-token" } }));

    if (!user) {
      return NextResponse.json({ error: "User profile not found." }, { status: 401 });
    }

    const lower = message.toLowerCase();
    const toolCalls: ToolTrace[] = [];

    // 1. Handle explicit order confirmation ("yes", "confirm order")
    if (
      confirmationId &&
      /^(yes|yeah|yep|confirm|place order|go ahead|ok|okay)\b/i.test(lower)
    ) {
      const placed = await placeOrder(user, confirmationId);
      toolCalls.push({
        tool: "place_order",
        args: { confirmation_id: confirmationId },
        status: "error" in placed ? "blocked" : "ok",
      });

      if ("error" in placed) {
        return NextResponse.json({
          reply: placed.error,
          addItems: [],
          matchedRestaurants: [],
          toolCalls,
        });
      }

      return NextResponse.json({
        reply: `Order #${placed.orderId.slice(-6).toUpperCase()} placed! Total ₹${placed.totalInr}, ETA ~${placed.etaMinutes} mins.`,
        addItems: [],
        matchedRestaurants: [],
        order: placed,
        toolCalls,
      });
    }

    // 2. Check for ambiguous request -> ask one clarifying question
    const isAmbiguous =
      /^(something nice|surprise me|anything|food|lunch|dinner|breakfast|hungry|eat)$/i.test(
        lower
      );
    if (isAmbiguous) {
      return NextResponse.json({
        reply: `I'd love to help! What cuisine or dish are you craving in ${user.city}, and do you have a budget in mind?`,
        addItems: [],
        matchedRestaurants: [],
        needsClarification: true,
        toolCalls,
      });
    }

    // 3. Parse constraints
    const budget = parseBudget(lower);
    const maxEta = parseEta(lower);
    const wantsAddToCart = /\b(add|order|get me|give me|put in cart|want|include|buy|chahiye|le lo)\b/i.test(
      lower
    );

    const stopWords = new Set([
      "i", "want", "to", "eat", "something", "under", "below", "within", "for", "me", "please",
      "add", "order", "get", "give", "put", "in", "cart", "the", "a", "an", "and", "or", "with",
      "non", "spicy", "not", "mild", "veg", "vegetarian", "non-veg", "food", "dish", "dishes",
      "restaurant", "restaurants", "rs", "inr", "rupees", "show", "find", "suggest", "recommend",
      "arrives", "minutes", "mins", "min", "that", "am", "no", "peanuts", "peanut", "jain", "light",
    ]);

    const searchTerms = lower
      .replace(/₹\d+/g, "")
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((w: string) => w.length >= 3 && !stopWords.has(w) && !/^\d+$/.test(w));

    const queryTerm = searchTerms[0];

    const searchArgs = {
      city: user.city,
      query: queryTerm,
      maxPrice: budget ?? undefined,
      maxEtaMinutes: maxEta ?? undefined,
      openOnly: true,
    };

    let matched = await searchRestaurants(user, searchArgs);
    toolCalls.push({
      tool: "search_restaurants",
      args: searchArgs,
      status: "ok",
    });

    // Fallback without queryTerm if specific keyword returned 0
    if (matched.length === 0 && queryTerm) {
      matched = await searchRestaurants(user, {
        city: user.city,
        maxPrice: budget ?? undefined,
        maxEtaMinutes: maxEta ?? undefined,
        openOnly: true,
      });
      toolCalls.push({
        tool: "search_restaurants",
        args: { city: user.city, maxPrice: budget ?? undefined },
        status: "ok",
      });
    }

    const candidates = matched.flatMap((r) =>
      r.topDishes.map((d) => ({ ...d, restaurantId: r.id, restaurantName: r.name }))
    );

    if (candidates.length === 0) {
      return NextResponse.json({
        reply: `I couldn't find any ${user.diet}-safe dishes in ${user.city}${budget ? ` under ₹${budget}` : ""} without your allergens (${user.allergens.join(", ") || "none"}). Try adjusting your budget or city!`,
        addItems: [],
        matchedRestaurants: [],
        toolCalls,
      });
    }

    const topPick = candidates[0];
    const addItems = [];
    let preview: Awaited<ReturnType<typeof previewOrder>> | null = null;

    if (wantsAddToCart) {
      const added = await addToCart(user, topPick.id, 1);
      toolCalls.push({
        tool: "add_to_cart",
        args: { dish_id: topPick.id, quantity: 1 },
        status: added.ok ? "ok" : "blocked",
      });

      if (added.ok) {
        addItems.push({
          dishId: topPick.id,
          name: topPick.name,
          priceInr: topPick.priceInr,
          isVeg: topPick.vegType === "veg",
          restaurantId: topPick.restaurantId,
          restaurantName: topPick.restaurantName,
          quantity: 1,
        });

        preview = await previewOrder(user);
        toolCalls.push({
          tool: "preview_order",
          args: {},
          status: "error" in preview ? "blocked" : "ok",
        });
      }
    } else {
      await viewCart(user);
      toolCalls.push({ tool: "view_cart", args: {}, status: "ok" });
    }

    const summaryList = candidates
      .slice(0, 3)
      .map((d) => `${d.name} (₹${d.priceInr}, ~${d.etaMinutes}m from ${d.restaurantName})`)
      .join(" • ");

    const reply =
      addItems.length > 0 && preview && !("error" in preview)
        ? `Added ${topPick.name} (₹${topPick.priceInr}) from ${topPick.restaurantName} to your cart! Cart total: ₹${preview.totalInr}. Reply "yes" to confirm and place your order.`
        : `Top ${user.diet}-safe picks in ${user.city}: ${summaryList}. Say "order ${topPick.name}" to add it to your cart!`;

    return NextResponse.json({
      reply,
      addItems,
      matchedRestaurants: matched.slice(0, 4).map((r) => ({
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        rating: r.rating,
        dishes: r.topDishes.map((d) => ({
          id: d.id,
          name: d.name,
          priceInr: d.priceInr,
          isVeg: d.vegType === "veg",
          restaurantId: r.id,
        })),
      })),
      confirmationId: preview && !("error" in preview) ? preview.confirmation_id : undefined,
      toolCalls,
    });
  } catch (error) {
    console.error("POST /api/genie error:", error);
    return NextResponse.json(
      { error: "Genie had trouble thinking. Please try again." },
      { status: 500 }
    );
  }
}
