import { NextResponse } from "next/server";
import {
  getUserByBearerToken,
  searchRestaurants,
  getMenu,
  addToCart,
  viewCart,
  previewOrder,
  placeOrder,
  trackOrder,
  cancelOrder,
} from "@/lib/commerce";

const MCP_TOOLS = [
  {
    name: "search_restaurants",
    description:
      "Search open restaurants and matching dishes filtered by user diet, allergens, city, cuisine, price, rating, and ETA.",
    inputSchema: {
      type: "object",
      properties: {
        city: { type: "string", description: "City name (defaults to user city)" },
        cuisine: { type: "string", description: "Cuisine filter" },
        query: { type: "string", description: "Dish or restaurant keyword" },
        maxPrice: { type: "number", description: "Maximum dish price in INR" },
        minRating: { type: "number", description: "Minimum restaurant rating" },
        maxEtaMinutes: { type: "number", description: "Maximum delivery ETA in minutes" },
      },
    },
  },
  {
    name: "get_menu",
    description: "Get the full menu for a specific restaurant ID (e.g. R001).",
    inputSchema: {
      type: "object",
      properties: {
        restaurant_id: { type: "string", description: "Restaurant ID (e.g. R001)" },
      },
      required: ["restaurant_id"],
    },
  },
  {
    name: "add_to_cart",
    description:
      "Add a dish to the user's cart. Enforces open-restaurant, diet, and allergen guardrails.",
    inputSchema: {
      type: "object",
      properties: {
        dish_id: { type: "string", description: "Dish ID (e.g. D0001)" },
        quantity: { type: "integer", minimum: 1, maximum: 20, default: 1 },
      },
      required: ["dish_id"],
    },
  },
  {
    name: "view_cart",
    description: "View the current user's cart items and subtotal.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "preview_order",
    description:
      "Preview the current cart and generate a short-lived confirmation_id required by place_order.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "place_order",
    description:
      "Place the order using a valid, unexpired confirmation_id from preview_order.",
    inputSchema: {
      type: "object",
      properties: {
        confirmation_id: {
          type: "string",
          description: "Confirmation ID returned by preview_order",
        },
      },
      required: ["confirmation_id"],
    },
  },
  {
    name: "track_order",
    description: "Track an existing order's live lifecycle status.",
    inputSchema: {
      type: "object",
      properties: {
        order_id: { type: "string", description: "Order ID" },
      },
      required: ["order_id"],
    },
  },
  {
    name: "cancel_order",
    description: "Cancel an existing order if it has not been delivered yet.",
    inputSchema: {
      type: "object",
      properties: {
        order_id: { type: "string", description: "Order ID" },
      },
      required: ["order_id"],
    },
  },
];

function jsonRpcError(id: unknown, code: number, message: string) {
  return NextResponse.json(
    { jsonrpc: "2.0", id: id ?? null, error: { code, message } },
    { status: code === -32001 ? 401 : 200 }
  );
}

export async function GET() {
  return NextResponse.json({
    name: "twiggy-genie-mcp",
    version: "1.0.0",
    transport: "streamable-http",
    tools: MCP_TOOLS.map((t) => t.name),
  });
}

export async function POST(req: Request) {
  let body: { jsonrpc?: string; id?: unknown; method?: string; params?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return jsonRpcError(null, -32700, "Parse error");
  }

  const { id, method, params } = body;

  if (method === "initialize") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "twiggy-genie-mcp", version: "1.0.0" },
      },
    });
  }

  if (method === "notifications/initialized") {
    return new NextResponse(null, { status: 204 });
  }

  if (method === "ping") {
    return NextResponse.json({ jsonrpc: "2.0", id, result: {} });
  }

  // Authenticate per-user Bearer token for tool calls & listing
  const user = await getUserByBearerToken(req.headers.get("authorization"));
  if (!user) {
    return jsonRpcError(id, -32001, "Unauthorized: valid Bearer token required.");
  }

  if (method === "tools/list") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: { tools: MCP_TOOLS },
    });
  }

  if (method === "tools/call") {
    const toolName = typeof params?.name === "string" ? params.name : "";
    const args = (params?.arguments ?? {}) as Record<string, unknown>;

    try {
      let data: unknown;
      let isError = false;

      switch (toolName) {
        case "search_restaurants":
          data = await searchRestaurants(user, {
            city: typeof args.city === "string" ? args.city : undefined,
            cuisine: typeof args.cuisine === "string" ? args.cuisine : undefined,
            query: typeof args.query === "string" ? args.query : undefined,
            maxPrice: typeof args.maxPrice === "number" ? args.maxPrice : undefined,
            minRating: typeof args.minRating === "number" ? args.minRating : undefined,
            maxEtaMinutes:
              typeof args.maxEtaMinutes === "number" ? args.maxEtaMinutes : undefined,
          });
          break;

        case "get_menu":
          data = await getMenu(user, String(args.restaurant_id ?? ""));
          if ((data as { error?: string }).error) isError = true;
          break;

        case "add_to_cart": {
          const res = await addToCart(
            user,
            String(args.dish_id ?? ""),
            typeof args.quantity === "number" ? args.quantity : 1
          );
          data = res;
          if (!res.ok) isError = true;
          break;
        }

        case "view_cart":
          data = await viewCart(user);
          break;

        case "preview_order":
          data = await previewOrder(user);
          if ((data as { error?: string }).error) isError = true;
          break;

        case "place_order":
          data = await placeOrder(user, String(args.confirmation_id ?? ""));
          if ((data as { error?: string }).error) isError = true;
          break;

        case "track_order":
          data = await trackOrder(user, String(args.order_id ?? ""));
          if ((data as { error?: string }).error) isError = true;
          break;

        case "cancel_order":
          data = await cancelOrder(user, String(args.order_id ?? ""));
          if ((data as { error?: string }).error) isError = true;
          break;

        default:
          return jsonRpcError(id, -32601, `Unknown tool: ${toolName}`);
      }

      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
          isError,
        },
      });
    } catch (err) {
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: err instanceof Error ? err.message : "Tool execution failed",
              }),
            },
          ],
          isError: true,
        },
      });
    }
  }

  return jsonRpcError(id, -32601, `Method not found: ${method}`);
}
