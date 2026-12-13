import { createClient } from "@supabase/supabase-js";

/**
 * Server-ONLY Supabase Service Role client.
 * Never import this file into any Client Component.
 */
export function createAdminSupabaseClient() {
  if (typeof window !== "undefined") {
    throw new Error("Security Violation: Service role client cannot run in the browser.");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY on server."
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
