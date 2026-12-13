import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const ALLOWED_BUCKETS = new Set(["payment-proofs", "repair-evidence"]);

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { bucket, path } = (await request.json()) as {
      bucket?: string;
      path?: string;
    };

    if (!bucket || !path || !ALLOWED_BUCKETS.has(bucket)) {
      return NextResponse.json({ error: "Invalid bucket or path" }, { status: 400 });
    }

    // Signed URL respects Storage RLS policies for the authenticated caller
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, 300);

    if (error || !data?.signedUrl) {
      return NextResponse.json(
        { error: error?.message ?? "Access denied or file not found" },
        { status: 403 }
      );
    }

    return NextResponse.json({ signedUrl: data.signedUrl });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
