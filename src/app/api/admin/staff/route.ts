import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createStaffSchema } from "@/lib/validations/schemas";

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: caller } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .single();

    if (!caller || caller.role !== "admin" || !caller.is_active) {
      return NextResponse.json(
        { error: "Forbidden: Administrator privileges required." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 }
      );
    }

    const adminClient = createAdminSupabaseClient();

    const { data: created, error: createErr } =
      await adminClient.auth.admin.createUser({
        email: parsed.data.email,
        password: parsed.data.password,
        email_confirm: true,
        user_metadata: {
          full_name: parsed.data.full_name,
          phone: parsed.data.phone,
        },
      });

    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message ?? "Failed to create technician account" },
        { status: 400 }
      );
    }

    // Explicitly promote to 'staff' using service-role client
    const { error: profileErr } = await adminClient
      .from("profiles")
      .upsert({
        id: created.user.id,
        role: "staff",
        full_name: parsed.data.full_name,
        email: parsed.data.email,
        phone: parsed.data.phone,
        specialization: parsed.data.specialization || null,
        is_active: true,
      });

    if (profileErr) {
      return NextResponse.json({ error: profileErr.message }, { status: 500 });
    }

    await adminClient.from("audit_logs").insert({
      actor_id: user.id,
      action: "CREATE_STAFF_ACCOUNT",
      entity_type: "profiles",
      entity_id: created.user.id,
      new_values: {
        email: parsed.data.email,
        full_name: parsed.data.full_name,
        role: "staff",
      },
    });

    return NextResponse.json({
      id: created.user.id,
      email: parsed.data.email,
      full_name: parsed.data.full_name,
      role: "staff",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
