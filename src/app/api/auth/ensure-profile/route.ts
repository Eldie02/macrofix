import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

/**
 * Ensures the currently authenticated user has a row in public.profiles.
 * If missing (e.g. account was registered before triggers.sql was applied),
 * safely creates a 'customer' profile (never grants elevated roles).
 */
export async function POST() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !user.email) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const adminClient = createAdminSupabaseClient();

    const { data: existing } = await adminClient
      .from("profiles")
      .select("role, is_active, full_name")
      .eq("id", user.id)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ profile: existing });
    }

    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const rawName =
      typeof meta.full_name === "string" && meta.full_name.trim().length >= 2
        ? meta.full_name.trim()
        : user.email.split("@")[0];
    const rawPhone =
      typeof meta.phone === "string" && meta.phone.trim().length > 0
        ? meta.phone.trim()
        : null;

    const { data: created, error: insertErr } = await adminClient
      .from("profiles")
      .insert({
        id: user.id,
        role: "customer",
        full_name: rawName,
        email: user.email,
        phone: rawPhone,
      })
      .select("role, is_active, full_name")
      .single();

    if (insertErr || !created) {
      return NextResponse.json(
        { error: insertErr?.message ?? "Failed to initialize profile" },
        { status: 500 }
      );
    }

    return NextResponse.json({ profile: created });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
