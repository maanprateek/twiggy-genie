import fs from "fs";
import path from "path";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient();

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

async function main() {
  const dataDir = path.join(process.cwd(), "data");
  const restaurantsRaw: RawRestaurant[] = JSON.parse(
    fs.readFileSync(path.join(dataDir, "restaurants.json"), "utf-8")
  );
  const dishesRaw: RawDish[] = JSON.parse(
    fs.readFileSync(path.join(dataDir, "dishes.json"), "utf-8")
  );

  console.log(`Seeding ${restaurantsRaw.length} restaurants and ${dishesRaw.length} dishes...`);

  // Clear existing data in dependency order
  await prisma.orderItem.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.dish.deleteMany();
  await prisma.restaurant.deleteMany();

  await prisma.restaurant.createMany({
    data: restaurantsRaw.map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: r.description ?? "",
      lat: r.lat,
      lng: r.lng,
      rating: r.rating,
      openHours: r.open_hours ?? "10:00-23:00",
      isOpen: r.is_open ?? true,
      priceBand: r.price_band ?? 2,
    })),
    skipDuplicates: true,
  });

  // Insert dishes in chunks of 500
  const chunkSize = 500;
  for (let i = 0; i < dishesRaw.length; i += chunkSize) {
    const chunk = dishesRaw.slice(i, i + chunkSize);
    await prisma.dish.createMany({
      data: chunk.map((d) => ({
        id: d.id,
        name: d.name,
        priceInr: Math.round(d.price),
        isVeg: d.veg_type === "veg",
        vegType: d.veg_type,
        jainFriendly: Boolean(d.jain_friendly),
        spiceLevel: d.spice_level ?? 2,
        allergens: Array.isArray(d.allergens) ? d.allergens : [],
        prepMinutes: d.prep_minutes ?? 15,
        rating: d.rating ?? 4.0,
        restaurantId: d.restaurant_id,
      })),
      skipDuplicates: true,
    });
  }

  // Ensure a default demo user exists
  await prisma.user.upsert({
    where: { email: "demo@twiggy.in" },
    update: {},
    create: {
      email: "demo@twiggy.in",
      name: "Demo User",
      token: "demo-twiggy-token",
      city: "Bengaluru",
      diet: "veg",
      allergens: [],
      defaultBudget: 500,
    },
  });

  console.log("Seeding complete!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
