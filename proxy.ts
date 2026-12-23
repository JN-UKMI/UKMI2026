import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { canAccessArticleEditor, getAllowedTabs } from "@/lib/admin-roles";

/**
 * Build the Content-Security-Policy header for the current request.
 * Uses a per-request nonce so we can drop `'unsafe-inline'` from the
 * `script-src` directive. `'strict-dynamic'` cascades trust to scripts
 * loaded by trusted (nonced) scripts, which is the modern recommendation.
 */
function buildCsp(nonce?: string): string {
  const isProd = process.env.NODE_ENV === "production";
  // Admin routes use per-request nonce + strict-dynamic (dynamic SSR).
  // Public routes are statically prerendered / ISR-cached, so Next.js inline
  // hydration chunks cannot carry per-request nonces and use 'self' 'unsafe-inline'.
  const scriptSrc = [
    "'self'",
    nonce ? `'nonce-${nonce}' 'strict-dynamic'` : "'unsafe-inline'",
    isProd ? "" : "'unsafe-eval'",
  ]
    .filter(Boolean)
    .join(" ");

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://cdn.sanity.io https://lh3.googleusercontent.com https://api.qrserver.com",
    "font-src 'self' data:",
    "connect-src 'self' https://*.sanity.io https://lh3.googleusercontent.com https://*.supabase.co https://va.vercel-scripts.com https://vitals.vercel-insights.com https://api.aladhan.com https://api.qrserver.com",
    "frame-src 'self' https://www.google.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

/**
 * Generate a cryptographically-random nonce per request.
 * Uses the Edge runtime's `crypto.randomUUID()` (available since Next 13.4+).
 */
function generateNonce(): string {
  // Strip dashes for a shorter, URL-safe token (~32 chars)
  return crypto.randomUUID().replace(/-/g, "");
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
  const isAdminArticlePath =
    pathname === "/admin/artikel" || pathname.startsWith("/admin/artikel/");

  // 1. Use per-request nonce CSP on /admin (dynamic), static-compatible CSP on public SSG/ISR routes.
  const nonce = isAdminPath ? generateNonce() : undefined;
  const csp = buildCsp(nonce);

  const requestHeaders = new Headers(request.headers);
  if (nonce) {
    requestHeaders.set("x-nonce", nonce);
  }

  // 2. Compute the base response and attach the CSP header.
  let response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("Content-Security-Policy", csp);

  // 3. Admin route protection (only on /admin paths).
  if (isAdminPath) {
    const session = await auth();

    if (!session || !session.user) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      response = NextResponse.redirect(loginUrl);
      response.headers.set("Content-Security-Policy", csp);
      if (nonce) response.headers.set("x-nonce", nonce);
    } else if (
      !session.user.isAdmin ||
      getAllowedTabs(session.user.roles).length === 0
    ) {
      response = NextResponse.redirect(new URL("/403", request.url));
      response.headers.set("Content-Security-Policy", csp);
      if (nonce) response.headers.set("x-nonce", nonce);
    } else if (
      isAdminArticlePath &&
      !canAccessArticleEditor(session.user.roles)
    ) {
      response = NextResponse.redirect(new URL("/403", request.url));
      response.headers.set("Content-Security-Policy", csp);
      if (nonce) response.headers.set("x-nonce", nonce);
    }
  }

  return response;
}

export const config = {
  /**
   * Run the proxy on every page route so we attach the nonce + CSP,
   * but skip Next.js internals, API routes, and static asset paths
   * for performance. Admin protection happens inside `proxy()` for
   * any path that happens to start with `/admin` (covered above).
   */
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
