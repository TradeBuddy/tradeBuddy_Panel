import { getStoredUser, getToken } from "../../api/baseApi";
import { useAppSelector } from "../../app/hooks";

/** The role in the stored JWT - read without verifying (the server checks it on every request). */
function tokenRole(): string | null {
  try {
    const token = getToken();
    return token ? (JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { role?: string }).role ?? null : null;
  } catch {
    return null;
  }
}

/** True for an ADMIN account. Admin accounts get the admin console only - never the trader app. */
export function isAdminSession(user: { role?: string } | null | undefined = getStoredUser()): boolean {
  return user?.role === "ADMIN" || tokenRole() === "ADMIN";
}

export function useIsAdmin(): boolean {
  const user = useAppSelector((state) => state.auth.user);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  return isAuthenticated && isAdminSession(user);
}

/** Paths an admin account may open; everything else is the trader app. */
export const isAdminPath = (pathname: string) => pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/backtesting");
