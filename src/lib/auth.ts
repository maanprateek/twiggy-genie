import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "twiggy_admin";

export function getExpectedAdminToken(): string {
  return process.env.SESSION_SECRET ?? "admin-ok";
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return Boolean(token && token === getExpectedAdminToken());
}
