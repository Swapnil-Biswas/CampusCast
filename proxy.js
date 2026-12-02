import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabaseUrl, supabaseKey, isSupabaseConfigured } from "./lib/supabase/config";

// Runs before page requests and refreshes the Supabase session cookie when it is about to expire.
export async function proxy(request) {
  let response = NextResponse.next({ request });
  if (!isSupabaseConfigured) return response;

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  let signedIn = false;
  try {
    const { data } = await supabase.auth.getClaims();   // checks the token locally (and refreshes it when it expires): no network call on most requests
    signedIn = Boolean(data?.claims?.sub);
  } catch {
    // Supabase unreachable: carry on signed out rather than failing the page.
  }

  // Signed-in students and admins land on their dashboard instead of the marketing page.
  if (signedIn && request.nextUrl.pathname === "/") {
    const redirect = NextResponse.redirect(new URL("/dashboard", request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));   // keep any refreshed session cookie
    return redirect;
  }
  return response;
}

export const config = {
  // Skip Next.js internals and static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4)$).*)"],
};
