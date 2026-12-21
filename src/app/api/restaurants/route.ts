import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminAuthenticated } from "@/lib/auth";

export async function GET() {
  try {
    const restaurants = await prisma.restaurant.findMany({
      include: {
        dishes: {
          orderBy: { name: "asc" },
        },
      },
      orderBy: { name: "asc" },
    });
    return NextResponse.json(restaurants);
  } catch (error) {
    console.error("GET /api/restaurants error:", error);
    return NextResponse.json(
      { error: "Failed to load restaurants." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Unauthorized. Admin login required." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const city =
      typeof body.city === "string" && body.city.trim()
        ? body.city.trim()
        : "Jaipur";
    const cuisine = typeof body.cuisine === "string" ? body.cuisine.trim() : "";
    const ratingRaw = Number(body.rating ?? 4.5);

    if (!name || name.length < 2 || name.length > 80) {
      return NextResponse.json(
        { error: "Restaurant name must be between 2 and 80 characters." },
        { status: 400 }
      );
    }

    if (!cuisine || cuisine.length < 2 || cuisine.length > 60) {
      return NextResponse.json(
        { error: "Cuisine must be between 2 and 60 characters." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(ratingRaw) || ratingRaw < 1 || ratingRaw > 5) {
      return NextResponse.json(
        { error: "Rating must be a number between 1.0 and 5.0." },
        { status: 400 }
      );
    }

    const restaurant = await prisma.restaurant.create({
      data: {
        id: `R_${Date.now()}`,
        name,
        city,
        cuisine,
        rating: Math.round(ratingRaw * 10) / 10,
      },
    });

    return NextResponse.json(restaurant, { status: 201 });
  } catch (error) {
    console.error("POST /api/restaurants error:", error);
    return NextResponse.json(
      { error: "Failed to create restaurant." },
      { status: 500 }
    );
  }
}
