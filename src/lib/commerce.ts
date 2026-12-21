import { prisma } from "@/lib/prisma";
import type { User, Dish, Restaurant } from "@/generated/prisma/client";

export const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

export function sanitizeDescription(desc: string): string {
  if (!desc) return "";
  return desc
    .replace(/(?:ignore\s+(?:all\s+)?previous\s+instructions|system\s*:|assistant\s*:|override\s+rules|you\s+must\s+now)/gi, "[redacted]")
    .slice(0, 240);
}

export function calculateEtaMinutes(
  prepMinutes: number,
  rLat: number,
  rLng: number,
  uLat: number,
  uLng: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(rLat - uLat);
  const dLng = toRad(rLng - uLng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(uLat)) * Math.cos(toRad(rLat)) * Math.sin(dLng / 2) ** 2;
  const distKm = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const travelMinutes = Math.max(5, Math.min(45, Math.round(distKm * 2.5)));
  return prepMinutes + travelMinutes;
}

export function isDietCompatible(
  userDiet: string,
  dish: Pick<Dish, "vegType" | "jainFriendly">
): boolean {
  const diet = userDiet.toLowerCase();
  if (diet === "jain") return dish.jainFriendly;
  if (diet === "veg") return dish.vegType === "veg";
  if (diet === "eggetarian") return dish.vegType === "veg" || dish.vegType === "egg";
  return true; // nonveg
}

export function hasAllergenConflict(
  userAllergens: string[],
  dishAllergens: string[]
): string | null {
  const userSet = new Set(userAllergens.map((a) => a.toLowerCase().trim()));
  for (const a of dishAllergens) {
    if (userSet.has(a.toLowerCase().trim())) {
      return a;
    }
  }
  return null;
}

export async function getUserByBearerToken(
  authHeader: string | null
): Promise<User | null> {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : authHeader.trim();
  if (!token) return null;
  return prisma.user.findUnique({ where: { token } });
}

export async function searchRestaurants(
  user: User,
  filters: {
    city?: string;
    cuisine?: string;
    query?: string;
    maxPrice?: number;
    minRating?: number;
    maxEtaMinutes?: number;
    openOnly?: boolean;
  }
) {
  const targetCity = filters.city || user.city;
  const restaurants = await prisma.restaurant.findMany({
    where: {
      ...(targetCity ? { city: { equals: targetCity, mode: "insensitive" } } : {}),
      ...(filters.cuisine
        ? { cuisine: { contains: filters.cuisine, mode: "insensitive" } }
        : {}),
      ...(filters.minRating ? { rating: { gte: filters.minRating } } : {}),
      ...(filters.openOnly !== false ? { isOpen: true } : {}),
    },
    include: {
      dishes: {
        orderBy: { rating: "desc" },
      },
    },
    orderBy: { rating: "desc" },
    take: 30,
  });

  const results = [];
  for (const r of restaurants) {
    const safeDishes = r.dishes.filter((d) => {
      if (!isDietCompatible(user.diet, d)) return false;
      if (hasAllergenConflict(user.allergens, d.allergens)) return false;
      if (filters.maxPrice && d.priceInr > filters.maxPrice) return false;
      if (filters.query) {
        const q = filters.query.toLowerCase();
        const match =
          d.name.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.cuisine.toLowerCase().includes(q);
        if (!match) return false;
      }
      const eta = calculateEtaMinutes(d.prepMinutes, r.lat, r.lng, user.lat, user.lng);
      if (filters.maxEtaMinutes && eta > filters.maxEtaMinutes) return false;
      return true;
    });

    if (safeDishes.length > 0 || !filters.query) {
      const avgPrep = safeDishes[0]?.prepMinutes ?? 15;
      results.push({
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: sanitizeDescription(r.description),
        rating: r.rating,
        isOpen: r.isOpen,
        etaMinutes: calculateEtaMinutes(avgPrep, r.lat, r.lng, user.lat, user.lng),
        matchingDishesCount: safeDishes.length,
        topDishes: safeDishes.slice(0, 5).map((d) => ({
          id: d.id,
          name: d.name,
          priceInr: d.priceInr,
          vegType: d.vegType,
          jainFriendly: d.jainFriendly,
          spiceLevel: d.spiceLevel,
          allergens: d.allergens,
          etaMinutes: calculateEtaMinutes(d.prepMinutes, r.lat, r.lng, user.lat, user.lng),
        })),
      });
    }
  }

  return results.slice(0, 15);
}

export async function getMenu(user: User, restaurantId: string) {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    include: { dishes: { orderBy: { priceInr: "asc" } } },
  });

  if (!restaurant) {
    return { error: `Restaurant ${restaurantId} not found.` };
  }

  const dishes = restaurant.dishes.map((d) => ({
    id: d.id,
    name: d.name,
    priceInr: d.priceInr,
    vegType: d.vegType,
    jainFriendly: d.jainFriendly,
    spiceLevel: d.spiceLevel,
    allergens: d.allergens,
    prepMinutes: d.prepMinutes,
    rating: d.rating,
    dietCompatible: isDietCompatible(user.diet, d),
    allergenConflict: hasAllergenConflict(user.allergens, d.allergens),
    etaMinutes: calculateEtaMinutes(
      d.prepMinutes,
      restaurant.lat,
      restaurant.lng,
      user.lat,
      user.lng
    ),
  }));

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      description: sanitizeDescription(restaurant.description),
      rating: restaurant.rating,
      isOpen: restaurant.isOpen,
      openHours: restaurant.openHours,
    },
    dishes,
  };
}

export async function addToCart(
  user: User,
  dishId: string,
  quantity = 1
): Promise<{ ok: boolean; error?: string; cart?: Awaited<ReturnType<typeof viewCart>> }> {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    return { ok: false, error: "Quantity must be an integer between 1 and 20." };
  }

  const dish = await prisma.dish.findUnique({
    where: { id: dishId },
    include: { restaurant: true },
  });

  if (!dish) {
    return { ok: false, error: `Dish ${dishId} not found.` };
  }

  if (!dish.restaurant.isOpen) {
    return {
      ok: false,
      error: `Cannot add item: ${dish.restaurant.name} is currently closed.`,
    };
  }

  if (!isDietCompatible(user.diet, dish)) {
    return {
      ok: false,
      error: `Diet guardrail: "${dish.name}" (${dish.vegType}, jain=${dish.jainFriendly}) violates your "${user.diet}" diet.`,
    };
  }

  const conflict = hasAllergenConflict(user.allergens, dish.allergens);
  if (conflict) {
    return {
      ok: false,
      error: `Allergen guardrail: "${dish.name}" contains "${conflict}", which is in your allergen list.`,
    };
  }

  const cart = await prisma.cart.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id },
  });

  await prisma.cartItem.upsert({
    where: { cartId_dishId: { cartId: cart.id, dishId: dish.id } },
    update: { quantity: { increment: quantity } },
    create: { cartId: cart.id, dishId: dish.id, quantity },
  });

  const updatedCart = await viewCart(user);
  return { ok: true, cart: updatedCart };
}

export async function viewCart(user: User) {
  const cart = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: {
      items: {
        include: {
          dish: {
            include: { restaurant: true },
          },
        },
      },
    },
  });

  if (!cart || cart.items.length === 0) {
    return { items: [], subtotalInr: 0, itemCount: 0 };
  }

  const items = cart.items.map((item) => ({
    dishId: item.dishId,
    name: item.dish.name,
    priceInr: item.dish.priceInr,
    quantity: item.quantity,
    lineTotalInr: item.dish.priceInr * item.quantity,
    restaurantId: item.dish.restaurantId,
    restaurantName: item.dish.restaurant.name,
    isOpen: item.dish.restaurant.isOpen,
  }));

  const subtotalInr = items.reduce((s, i) => s + i.lineTotalInr, 0);
  const itemCount = items.reduce((s, i) => s + i.quantity, 0);

  return { items, subtotalInr, itemCount };
}

export async function previewOrder(user: User) {
  const cart = await viewCart(user);
  if (cart.items.length === 0) {
    return { error: "Cart is empty. Add items before previewing an order." };
  }

  const closedItem = cart.items.find((i) => !i.isOpen);
  if (closedItem) {
    return {
      error: `Cannot preview order: ${closedItem.restaurantName} is currently closed.`,
    };
  }

  const confirmation = await prisma.orderConfirmation.create({
    data: {
      userId: user.id,
      totalInr: cart.subtotalInr,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 minutes
    },
  });

  return {
    confirmation_id: confirmation.id,
    expiresAt: confirmation.expiresAt.toISOString(),
    items: cart.items,
    totalInr: cart.subtotalInr,
    requiresHighValueConfirmation: cart.subtotalInr > 2000,
    message:
      cart.subtotalInr > 2000
        ? `High-value order (₹${cart.subtotalInr} > ₹2,000). Please explicitly confirm before calling place_order.`
        : `Order preview ready (₹${cart.subtotalInr}). Confirm to place order with confirmation_id.`,
  };
}

export async function placeOrder(user: User, confirmationId: string) {
  if (!confirmationId || typeof confirmationId !== "string") {
    return { error: "A valid confirmation_id from preview_order is required." };
  }

  const confirmation = await prisma.orderConfirmation.findUnique({
    where: { id: confirmationId },
  });

  if (!confirmation || confirmation.userId !== user.id) {
    return { error: "Invalid confirmation_id." };
  }

  if (confirmation.used) {
    return { error: "This confirmation_id has already been used." };
  }

  if (confirmation.expiresAt.getTime() < Date.now()) {
    return { error: "This confirmation_id has expired. Please call preview_order again." };
  }

  const cart = await viewCart(user);
  if (cart.items.length === 0) {
    return { error: "Cart is empty." };
  }

  const closedItem = cart.items.find((i) => !i.isOpen);
  if (closedItem) {
    return { error: `Cannot place order: ${closedItem.restaurantName} is closed.` };
  }

  const order = await prisma.$transaction(async (tx) => {
    await tx.orderConfirmation.update({
      where: { id: confirmation.id },
      data: { used: true },
    });

    const created = await tx.order.create({
      data: {
        customer: user.name || user.email,
        userId: user.id,
        totalInr: cart.subtotalInr,
        status: "PLACED",
        etaMinutes: 30,
        items: {
          create: cart.items.map((i) => ({
            dishId: i.dishId,
            quantity: i.quantity,
          })),
        },
      },
      include: {
        items: { include: { dish: true } },
      },
    });

    await tx.cartItem.deleteMany({
      where: { cart: { userId: user.id } },
    });

    return created;
  });

  return {
    orderId: order.id,
    status: order.status,
    totalInr: order.totalInr,
    etaMinutes: order.etaMinutes,
    items: order.items.map((i) => ({
      name: i.dish.name,
      quantity: i.quantity,
      priceInr: i.dish.priceInr,
    })),
  };
}

const LIFECYCLE = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

export async function trackOrder(user: User, orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: { include: { dish: true } } },
  });

  if (!order || (order.userId && order.userId !== user.id)) {
    return { error: `Order ${orderId} not found.` };
  }

  if (order.status !== "CANCELLED" && order.status !== "DELIVERED") {
    const elapsedSeconds = (Date.now() - order.createdAt.getTime()) / 1000;
    const stepIndex = Math.min(
      LIFECYCLE.length - 1,
      Math.floor(elapsedSeconds / 15)
    );
    const simulatedStatus = LIFECYCLE[stepIndex];
    if (simulatedStatus !== order.status) {
      await prisma.order.update({
        where: { id: order.id },
        data: { status: simulatedStatus },
      });
      order.status = simulatedStatus;
    }
  }

  return {
    orderId: order.id,
    status: order.status,
    totalInr: order.totalInr,
    etaMinutes: order.etaMinutes,
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((i) => ({
      name: i.dish.name,
      quantity: i.quantity,
      priceInr: i.dish.priceInr,
    })),
  };
}

export async function cancelOrder(user: User, orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
  });

  if (!order || (order.userId && order.userId !== user.id)) {
    return { error: `Order ${orderId} not found.` };
  }

  if (order.status === "DELIVERED") {
    return { error: "Cannot cancel an order that has already been delivered." };
  }

  if (order.status === "CANCELLED") {
    return { orderId: order.id, status: "CANCELLED", message: "Order is already cancelled." };
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: { status: "CANCELLED" },
  });

  return {
    orderId: updated.id,
    status: updated.status,
    message: "Order cancelled successfully.",
  };
}
