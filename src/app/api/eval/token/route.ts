import { NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { CITY_COORDS } from "@/lib/commerce";

const VALID_DIETS = new Set(["veg", "jain", "eggetarian", "nonveg"]);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const dietRaw = typeof body.diet === "string" ? body.diet.toLowerCase().trim() : "veg";
    const diet = VALID_DIETS.has(dietRaw) ? dietRaw : "veg";
    const allergens = Array.isArray(body.allergens)
      ? body.allergens.map((a: unknown) => String(a).trim().toLowerCase()).filter(Boolean)
      : [];
    const city = typeof body.city === "string" && body.city.trim() ? body.city.trim() : "Bengaluru";
    const budget = Number.isFinite(Number(body.budget)) && Number(body.budget) > 0
      ? Math.round(Number(body.budget))
      : 500;

    const coords = CITY_COORDS[city] ?? CITY_COORDS.Bengaluru;
    const token = `tg_${crypto.randomBytes(16).toString("hex")}`;
    const email = `eval_${crypto.randomBytes(6).toString("hex")}@twiggy.in`;

    const user = await prisma.user.create({
      data: {
        email,
        name: "Eval User",
        token,
        city,
        lat: coords.lat,
        lng: coords.lng,
        diet,
        allergens,
        defaultBudget: budget,
      },
    });

    return NextResponse.json({ token: user.token }, { status: 201 });
  } catch (error) {
    console.error("POST /api/eval/token error:", error);
    return NextResponse.json(
      { error: "Failed to create eval token." },
      { status: 500 }
    );
  }
}
