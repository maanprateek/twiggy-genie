import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAdminAuthenticated } from "@/lib/auth";

const ALLOWED_STATUSES = ["PENDING", "PREPARING", "DELIVERED", "CANCELLED"] as const;

export async function GET() {
  try {
    const orders = await prisma.order.findMany({
      include: {
        items: {
          include: { dish: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json(orders);
  } catch (error) {
    console.error("GET /api/orders error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load orders" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const customer = typeof body.customer === "string" ? body.customer.trim() : "";
    const items: { dishId: string; quantity: number }[] = Array.isArray(body.items)
      ? body.items
      : [];

    if (!customer || customer.length < 2 || customer.length > 80) {
      return NextResponse.json(
        { error: "Customer name must be between 2 and 80 characters." },
        { status: 400 }
      );
    }

    if (items.length === 0) {
      return NextResponse.json(
        { error: "At least 1 item is required to place an order." },
        { status: 400 }
      );
    }

    const dishIds = items.map((item) => String(item.dishId ?? ""));
    const dishes = await prisma.dish.findMany({
      where: { id: { in: dishIds } },
    });

    const priceMap = new Map<string, number>(
      dishes.map((d: { id: string; priceInr: number }) => [d.id, d.priceInr] as const)
    );

    let totalInr = 0;
    const validItems: { dishId: string; quantity: number }[] = [];

    for (const item of items) {
      const dishId = String(item.dishId ?? "");
      const qty = Number(item.quantity);
      const price = priceMap.get(dishId);
      if (!price || !Number.isInteger(qty) || qty <= 0 || qty > 50) {
        return NextResponse.json(
          { error: `Invalid dishId or quantity (1-50): ${dishId}` },
          { status: 400 }
        );
      }
      totalInr += price * qty;
      validItems.push({ dishId, quantity: qty });
    }

    const order = await prisma.order.create({
      data: {
        customer,
        totalInr,
        status: "PENDING",
        items: {
          create: validItems,
        },
      },
      include: {
        items: {
          include: { dish: true },
        },
      },
    });

    return NextResponse.json(order, { status: 201 });
  } catch (error) {
    console.error("POST /api/orders error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create order" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Unauthorized. Admin login required." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
    const status = typeof body.status === "string" ? body.status.trim().toUpperCase() : "";

    if (!orderId) {
      return NextResponse.json({ error: "orderId is required." }, { status: 400 });
    }

    if (!ALLOWED_STATUSES.includes(status as (typeof ALLOWED_STATUSES)[number])) {
      return NextResponse.json(
        { error: `Invalid status. Allowed: ${ALLOWED_STATUSES.join(", ")}` },
        { status: 400 }
      );
    }

    const updated = await prisma.order.update({
      where: { id: orderId },
      data: { status },
      include: {
        items: {
          include: { dish: true },
        },
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/orders error:", error);
    return NextResponse.json(
      { error: "Failed to update order status." },
      { status: 500 }
    );
  }
}
