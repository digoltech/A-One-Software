import { NextResponse, type NextRequest } from "next/server";
import { authDiagnostic } from "./src/lib/auth-diagnostics";
import { getApiOrigin } from "./src/lib/api-origin";

const protectedPaths = [
  "/dashboard",
  "/onboaridng",
  "/agents",
  "/bookings",
  "/branches",
  "/buses",
  "/drivers",
  "/finance",
  "/profile",
  "/routes",
  "/seat-layout",
  "/select-branch",
  "/settings",
  "/trips",
];

const userHeader = "x-aone-auth-user";
const sessionCookie = "aone_session";

function sessionApiUrl(path: string) {
  return new URL(path, getApiOrigin());
}

async function sessionRequest(path: string, cookie: string) {
  const url = sessionApiUrl(path);
  authDiagnostic("session.request", { apiOrigin: url.origin, path });
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Cookie: cookie },
      cache: "no-store",
    });
  } catch {
    authDiagnostic("session.network-error", { apiOrigin: url.origin, path });
    throw new Error("Session API request failed");
  }
  authDiagnostic("session.response", {
    apiOrigin: url.origin,
    path,
    status: response.status,
  });
  if (!response.ok && response.status !== 401 && response.status !== 403)
    console.error("Session validation failed", {
      path,
      status: response.status,
    });
  return response;
}

async function resolveProxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (
    !protectedPaths.some(
      (prefix) => path === prefix || path.startsWith(`${prefix}/`),
    )
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(sessionCookie)?.value;
  let authenticated = false;

  if (token) {
    try {
      const response = await sessionRequest(
        "/api/auth/me",
        `${sessionCookie}=${token}`,
      );
      if (response.ok) {
        const payload = (await response.json()) as {
          data?: {
            onboardingCompleted?: boolean;
            emailVerified?: boolean;
            role?: string;
          } & Record<string, unknown>;
        };
        authenticated = true;
        if (payload.data?.emailVerified !== true) {
          return NextResponse.redirect(
            new URL("/auth/verify-email", request.url),
          );
        }

        const normalizedPath = path.replace(/\/$/, "");
        const isOnboarding = normalizedPath === "/onboaridng";
        const onboardingDone = payload.data?.onboardingCompleted === true;
        const recoveryPage = [
          "/dashboard/home",
          "/profile",
          "/settings",
          "/dashboard/settings",
          "/dashboard/notifications",
        ].includes(normalizedPath);

        if (isOnboarding && onboardingDone) {
          return NextResponse.redirect(new URL("/dashboard/home", request.url));
        }
        if (!isOnboarding && !onboardingDone && !recoveryPage) {
          return NextResponse.redirect(new URL("/onboaridng/", request.url));
        }

        if (payload.data) {
          const requestHeaders = new Headers(request.headers);
          requestHeaders.set("x-aone-auth-realm", "CUSTOMER");
          requestHeaders.set(userHeader, JSON.stringify(payload.data));
          return NextResponse.next({ request: { headers: requestHeaders } });
        }
      }
    } catch {
      console.error("Session validation could not reach or read the API");
      authenticated = false;
    }
  }

  if (!authenticated) {
    const loginUrl = new URL("/auth/login", request.url);
    loginUrl.searchParams.set("from", path);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export async function proxy(request: NextRequest) {
  authDiagnostic("proxy.request", {
    path: request.nextUrl.pathname,
    hasSessionCookie: Boolean(request.cookies.get(sessionCookie)?.value),
  });
  const response = await resolveProxy(request);
  const location = response.headers.get("location");
  const next = response.headers.get("x-middleware-next") === "1";
  authDiagnostic("proxy.result", {
    path: request.nextUrl.pathname,
    status: response.status,
    next,
    forwardsUser: response.headers.has(`x-middleware-request-${userHeader}`),
    redirectPath: location ? new URL(location, request.url).pathname : null,
  });
  if (process.env.AUTH_DEBUG === "1") {
    response.headers.set("X-Aone-Auth-Proxy", next ? "next" : "redirect");
  }
  if (
    protectedPaths.some(
      (prefix) =>
        request.nextUrl.pathname === prefix ||
        request.nextUrl.pathname.startsWith(`${prefix}/`),
    )
  ) {
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
  }
  return response;
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/onboaridng/:path*",
    "/agents/:path*",
    "/bookings/:path*",
    "/branches/:path*",
    "/buses/:path*",
    "/drivers/:path*",
    "/finance/:path*",
    "/profile/:path*",
    "/routes/:path*",
    "/seat-layout/:path*",
    "/settings/:path*",
    "/trips/:path*",
  ],
};
