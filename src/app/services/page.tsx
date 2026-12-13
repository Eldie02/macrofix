"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Clock, Search } from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DEFAULT_SERVICES, type PublicServiceItem } from "@/lib/data/default-catalog";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { formatPHP } from "@/lib/utils/format";

export default function ServicesCatalogPage() {
  const [services, setServices] = React.useState<PublicServiceItem[]>(DEFAULT_SERVICES);
  const [query, setQuery] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState("All");

  React.useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    supabase
      .from("services")
      .select("id, name, description, estimated_price, estimated_duration_minutes, category:service_categories(name, slug)")
      .eq("is_available", true)
      .then(({ data }) => {
        if (data && data.length > 0) {
          const mapped: PublicServiceItem[] = data.map((row: Record<string, unknown>) => {
            const cat = row.category as { name?: string; slug?: string } | null;
            return {
              id: String(row.id),
              name: String(row.name),
              description: String(row.description ?? ""),
              estimated_price: Number(row.estimated_price),
              estimated_duration_minutes: Number(row.estimated_duration_minutes),
              category: cat?.name ?? "Repair",
              slug: cat?.slug ?? "repair",
            };
          });
          setServices(mapped);
        }
      });
  }, []);

  const categories = React.useMemo(
    () => ["All", ...Array.from(new Set(services.map((s) => s.category)))],
    [services]
  );

  const filtered = services.filter((s) => {
    const matchesCat = selectedCategory === "All" || s.category === selectedCategory;
    const matchesQ =
      !query.trim() ||
      s.name.toLowerCase().includes(query.toLowerCase()) ||
      s.description.toLowerCase().includes(query.toLowerCase()) ||
      s.category.toLowerCase().includes(query.toLowerCase());
    return matchesCat && matchesQ;
  });

  return (
    <div className="min-h-screen bg-[#050D15] text-[#F5F8FC]">
      <header className="sticky top-0 z-40 border-b border-[#A3B1C2]/15 bg-[#050D15]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo />
          <div className="flex items-center gap-2.5">
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">Sign In</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/customer/book">Book a Repair</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-8">
          <Badge variant="cyan" className="mb-3">
            Service Directory
          </Badge>
          <h1 className="text-3xl font-bold sm:text-4xl">Repair Services &amp; Estimates</h1>
          <p className="mt-2 max-w-2xl text-sm text-[#A3B1C2]">
            Browse all 10 repair categories. Select one or multiple services when booking your Walk-In or Home Service appointment.
          </p>
        </div>

        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#A3B1C2]" />
            <Input
              placeholder="Search screen, battery, water damage..."
              className="pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedCategory === cat
                    ? "bg-[#B7FF2A] text-[#050D15]"
                    : "border border-[#A3B1C2]/20 bg-[#101F2D] text-[#A3B1C2] hover:text-[#F5F8FC]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((srv) => (
            <Card key={srv.id} className="flex flex-col justify-between p-6">
              <div>
                <Badge variant="default" className="mb-3">
                  {srv.category}
                </Badge>
                <h2 className="text-lg font-semibold">{srv.name}</h2>
                <p className="mt-2 text-sm text-[#A3B1C2]">{srv.description}</p>
              </div>
              <div className="mt-6 flex items-center justify-between border-t border-[#A3B1C2]/15 pt-4">
                <div>
                  <p className="text-xs text-[#A3B1C2]">Estimated Price</p>
                  <p className="text-lg font-bold text-[#B7FF2A]">
                    {formatPHP(srv.estimated_price)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="flex items-center justify-end gap-1 text-xs text-[#A3B1C2]">
                    <Clock className="h-3.5 w-3.5 text-[#24C8F5]" />
                    ~{srv.estimated_duration_minutes} mins
                  </p>
                  <Button asChild size="sm" variant="cyan" className="mt-2">
                    <Link href="/customer/book">
                      Book
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
