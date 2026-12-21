import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserByBearerToken, CITY_COORDS } from "@/lib/commerce";

export async function GET(req: Request) {
  const user =
    (await getUserByBearerToken(req.headers.get("authorization"))) ??
    (await prisma.user.findUnique({ where: { token: "demo-twiggy-token" } }));

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({
    id: user.id,
    email: user.email,
    name: user.name,
    address: user.address,
    city: user.city,
    diet: user.diet,
    allergens: user.allergens,
    defaultBudget: user.defaultBudget,
  });
}

export async function PATCH(req: Request) {
  const user =
    (await getUserByBearerToken(req.headers.get("authorization"))) ??
    (await prisma.user.findUnique({ where: { token: "demo-twiggy-token" } }));

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const city = typeof body.city === "string" && body.city.trim() ? body.city.trim() : user.city;
  const coords = CITY_COORDS[city] ?? { lat: user.lat, lng: user.lng };

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      name: typeof body.name === "string" ? body.name.trim() : user.name,
      address: typeof body.address === "string" ? body.address.trim() : user.address,
      city,
      lat: coords.lat,
      lng: coords.lng,
      diet: typeof body.diet === "string" ? body.diet.toLowerCase() : user.diet,
      allergens: Array.isArray(body.allergens)
        ? body.allergens.map((a: unknown) => String(a).trim().toLowerCase()).filter(Boolean)
        : user.allergens,
      defaultBudget: Number.isFinite(Number(body.defaultBudget))
        ? Math.round(Number(body.defaultBudget))
        : user.defaultBudget,
    },
  });

  return NextResponse.json({
    id: updated.id,
    email: updated.email,
    name: updated.name,
    address: updated.address,
    city: updated.city,
    diet: updated.diet,
    allergens: updated.allergens,
    defaultBudget: updated.defaultBudget,
  });
}
