"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AlertTriangle, ArrowRight, Lock, Mail } from "lucide-react";
import { loginSchema } from "@/lib/validations/schemas";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import type { z } from "zod";

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [submitting, setSubmitting] = React.useState(false);
  const configured = isSupabaseConfigured();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginForm) {
    if (!configured) {
      toast.error("Supabase is not configured yet. Add credentials to .env.local.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });

      if (error || !data.user) {
        toast.error(error?.message ?? "Invalid email or password");
        return;
      }

      let { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, is_active, full_name")
        .eq("id", data.user.id)
        .maybeSingle();

      // Self-heal if user registered before triggers.sql was executed or profile wasn't backfilled
      if (profileError || !profile) {
        const res = await fetch("/api/auth/ensure-profile", { method: "POST" });
        if (res.ok) {
          const ensured = await res.json();
          profile = ensured.profile;
          profileError = null;
        }
      }

      if (profileError || !profile) {
        toast.error(
          profileError?.message
            ? `Profile error: ${profileError.message}`
            : "Account profile not found. Make sure you ran supabase/triggers.sql and supabase/policies.sql in Supabase."
        );
        return;
      }

      if (!profile.is_active) {
        await supabase.auth.signOut();
        toast.error("Your account is deactivated. Contact an administrator.");
        return;
      }

      toast.success(`Welcome back, ${profile.full_name}`);
      const target =
        profile.role === "admin"
          ? "/admin"
          : profile.role === "staff"
            ? "/staff"
            : "/customer";
      router.push(target);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#050D15] bg-grid-pattern px-4 py-12">
      <div className="mb-8">
        <BrandLogo />
      </div>

      <Card className="w-full max-w-md border-[#A3B1C2]/20">
        <CardHeader>
          <CardTitle className="text-2xl">Sign in to MicroFix</CardTitle>
          <CardDescription>
            Access your customer bookings, technician dispatch queue, or admin console.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!configured && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Supabase environment variables are not configured yet. Add{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
                <code className="font-mono">.env.local</code> to enable authentication.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <Label htmlFor="email">Email Address</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#A3B1C2]" />
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  className="pl-9"
                  {...register("email")}
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-red-400">{errors.email.message}</p>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <Label htmlFor="password" className="mb-0">
                  Password
                </Label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-[#24C8F5] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#A3B1C2]" />
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  className="pl-9"
                  {...register("password")}
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-red-400">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              {submitting ? "Signing in..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="mt-6 border-t border-[#A3B1C2]/15 pt-5 text-center text-sm text-[#A3B1C2]">
            New customer?{" "}
            <Link href="/register" className="font-semibold text-[#B7FF2A] hover:underline">
              Create a customer account
            </Link>
            <p className="mt-2 text-xs text-[#A3B1C2]/70">
              Technician accounts are provisioned exclusively by MicroFix administrators.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
