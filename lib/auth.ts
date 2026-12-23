import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import type { NextResponse } from "next/server";
import { getSupabaseAdmin } from "./supabase";
import { logAdminActivity } from "./admin-log";
import {
  canAccessTab,
  getAllowedTabs,
  parseAdminRoles,
  type AdminRole,
  type AdminTab,
} from "./admin-roles";
import { apiForbidden, apiUnauthorized } from "./api-response";

export interface AdminAccessInfo {
  isAdmin: boolean;
  roles: AdminRole[];
  isEnv: boolean;
}

export interface AuthorizedAdmin {
  email: string;
  name?: string | null;
  image?: string | null;
  isAdmin: true;
  roles: AdminRole[];
}

const authSecret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
if (process.env.NODE_ENV === "production" && !authSecret) {
  throw new Error("AUTH_SECRET harus dikonfigurasi pada production.");
}

/**
 * Parses and returns the list of allowed admin email addresses from process.env.ADMIN_EMAILS.
 */
export function getEnvAdminEmails(): string[] {
  const envEmails = process.env.ADMIN_EMAILS || "";
  return envEmails
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Fetches all allowed admin emails from Supabase table + process.env.ADMIN_EMAILS.
 */
export async function getAdminEmails(): Promise<string[]> {
  const envEmails = getEnvAdminEmails();

  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data, error } = await supabase
        .from("admin_emails")
        .select("email");

      if (!error && Array.isArray(data)) {
        const dbEmails = data
          .map((row: { email: string }) => row.email?.trim().toLowerCase())
          .filter(Boolean);
        return Array.from(new Set([...envEmails, ...dbEmails]));
      }
    }
  } catch {
    // Fallback gracefully to envEmails if database is not reachable
  }

  return envEmails;
}

/**
 * Resolves admin status and effective multi-roles for an email address
 * from Supabase `admin_emails` (`name` column) + `process.env.ADMIN_EMAILS`.
 */
export async function getAdminAccessForEmail(
  email?: string | null
): Promise<AdminAccessInfo> {
  const normEmail = email?.trim().toLowerCase() || "";
  if (!normEmail) {
    return { isAdmin: false, roles: [], isEnv: false };
  }

  const isEnv = getEnvAdminEmails().includes(normEmail);

  try {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data, error } = await supabase
        .from("admin_emails")
        .select("email, name");

      if (!error && Array.isArray(data)) {
        const matched = data.find(
          (row: { email?: string | null; name?: string | null }) =>
            row.email?.trim().toLowerCase() === normEmail
        );

        if (matched) {
          const roles = parseAdminRoles(matched.name, {
            isEnv,
            fallbackToAdminIfEmpty: true,
          });
          return {
            isAdmin: roles.length > 0 && getAllowedTabs(roles).length > 0,
            roles,
            isEnv,
          };
        }
      }
    }
  } catch {
    // Fallback gracefully to envEmails if database is not reachable
  }

  if (isEnv) {
    return { isAdmin: true, roles: ["Admin"], isEnv: true };
  }

  return { isAdmin: false, roles: [], isEnv: false };
}

/**
 * Checks if a given email is present in the admin allowlist (Async check with Supabase DB + env).
 */
export async function isEmailAdminAsync(email?: string | null): Promise<boolean> {
  const access = await getAdminAccessForEmail(email);
  return access.isAdmin;
}

/**
 * Synchronous check against process.env.ADMIN_EMAILS (for quick sync filters).
 */
export function isEmailAdmin(email?: string | null): boolean {
  if (!email) return false;
  const allowlist = getEnvAdminEmails();
  return allowlist.includes(email.trim().toLowerCase());
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: authSecret,
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60, // 24 hours
  },
  pages: {
    signIn: "/login",
    error: "/403",
  },
  callbacks: {
    async jwt({ token, user }) {
      const emailToCheck = user?.email || token?.email;
      if (emailToCheck) {
        const access = await getAdminAccessForEmail(emailToCheck);
        token.isAdmin = access.isAdmin;
        token.roles = access.roles;
      } else {
        token.isAdmin = false;
        token.roles = [];
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.isAdmin = Boolean(token.isAdmin);
        session.user.roles = Array.isArray(token.roles)
          ? (token.roles as AdminRole[])
          : [];
      }
      return session;
    },
  },
  events: {
    async signIn({ user }) {
      if (user?.email && (await isEmailAdminAsync(user.email))) {
        await logAdminActivity({
          admin_email: user.email,
          admin_name: user.name || null,
          action: "login",
          target_type: "session",
          target_name: user.email,
        });
      }
    },
    async signOut(params) {
      if (!("token" in params) || !params.token) return;
      const email = typeof params.token.email === "string" ? params.token.email : null;
      if (email && params.token.isAdmin) {
        await logAdminActivity({
          admin_email: email,
          admin_name: typeof params.token.name === "string" ? params.token.name : null,
          action: "logout",
          target_type: "session",
          target_name: email,
        });
      }
    },
  },
});

/**
 * Server-side helper to check if the current user session is an authorized admin.
 */
export async function isAdmin(): Promise<boolean> {
  const session = await auth();
  return Boolean(session?.user?.email && (await isEmailAdminAsync(session.user.email)));
}

/**
 * Server-side helper to fetch the current authenticated user session.
 */
export async function getCurrentUser() {
  const session = await auth();
  return session?.user || null;
}

/**
 * Server-side protection helper that returns the authorized admin (with live
 * roles from DB + env), or null if unauthenticated / unauthorized.
 */
export async function requireAdmin(): Promise<AuthorizedAdmin | null> {
  const user = await getCurrentUser();
  if (!user?.email) {
    return null;
  }

  const access = await getAdminAccessForEmail(user.email);
  if (!access.isAdmin) {
    return null;
  }

  return {
    email: user.email,
    name: user.name ?? null,
    image: user.image ?? null,
    isAdmin: true,
    roles: access.roles,
  };
}

/**
 * Server-side RBAC helper for API routes.
 * Enforces both valid admin session AND tab-level role permission (returns 403).
 */
export async function requireAdminPermission(
  tab: AdminTab
): Promise<
  | { ok: true; admin: AuthorizedAdmin }
  | { ok: false; response: NextResponse }
> {
  const admin = await requireAdmin();
  if (!admin) {
    return {
      ok: false,
      response: apiUnauthorized("Akses ditolak: Sesi admin tidak valid."),
    };
  }

  if (!canAccessTab(admin.roles, tab)) {
    return {
      ok: false,
      response: apiForbidden(
        "Akses ditolak: Role Anda tidak memiliki izin untuk mengakses fitur ini."
      ),
    };
  }

  return { ok: true, admin };
}

