import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminAuthenticated } from "@/lib/auth";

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
    const restaurantId =
      typeof body.restaurantId === "string" ? body.restaurantId.trim() : "";
    const priceInr = Number(body.priceInr);
    const isVeg = typeof body.isVeg === "boolean" ? body.isVeg : Boolean(body.isVeg);

    if (!name || name.length < 2 || name.length > 80) {
      return NextResponse.json(
        { error: "Dish name must be between 2 and 80 characters." },
        { status: 400 }
      );
    }

    if (!restaurantId) {
      return NextResponse.json(
        { error: "Valid restaurantId is required." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(priceInr) || priceInr <= 0 || priceInr > 50000) {
      return NextResponse.json(
        { error: "priceInr must be a positive number up to 50,000." },
        { status: 400 }
      );
    }

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true },
    });

    if (!restaurant) {
      return NextResponse.json(
        { error: "Restaurant not found." },
        { status: 404 }
      );
    }

    const dish = await prisma.dish.create({
      data: {
        id: `D_${Date.now()}`,
        name,
        restaurantId,
        priceInr: Math.round(priceInr),
        isVeg,
      },
    });

    return NextResponse.json(dish, { status: 201 });
  } catch (error) {
    console.error("POST /api/dishes error:", error);
    return NextResponse.json(
      { error: "Failed to add dish." },
      { status: 500 }
    );
  }
}
