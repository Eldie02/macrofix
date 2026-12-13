import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  Cpu,
  Home,
  Leaf,
  MapPin,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Wallet,
  Wrench,
} from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { FaqAccordion } from "@/components/landing/faq-accordion";
import {
  FloatingTelemetry,
  HoverLift,
  ScrollProgressBar,
  ScrollReveal,
} from "@/components/landing/scroll-reveal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DEFAULT_SERVICES,
  DEMO_TESTIMONIALS,
  SUPPORTED_BRANDS,
} from "@/lib/data/default-catalog";
import { formatPHP } from "@/lib/utils/format";

export default function HomePage() {
  const featuredServices = DEFAULT_SERVICES.slice(0, 8);

  return (
    <div className="min-h-screen bg-[#050D15] text-[#F5F8FC]">
      <ScrollProgressBar />

      {/* Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#A3B1C2]/15 bg-[#050D15]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo />

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#A3B1C2] md:flex">
            <Link href="/services" className="transition-colors hover:text-[#F5F8FC]">
              Services
            </Link>
            <a href="#workflow" className="transition-colors hover:text-[#F5F8FC]">
              How It Works
            </a>
            <a href="#modes" className="transition-colors hover:text-[#F5F8FC]">
              Walk-In &amp; Home
            </a>
            <a href="#faq" className="transition-colors hover:text-[#F5F8FC]">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">Sign In</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/customer/book">
                Book a Repair
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-grid-pattern pb-20 pt-14 sm:pt-20 lg:pb-28 lg:pt-24">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-[#24C8F5]/10 blur-3xl" />
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <ScrollReveal className="lg:col-span-7" y={20}>
            <Badge variant="cyan" className="mb-5">
              <Sparkles className="h-3.5 w-3.5" />
              Walk-In Shop &amp; On-Demand Home Dispatch
            </Badge>

            <h1 className="text-4xl font-extrabold tracking-tight text-[#F5F8FC] sm:text-5xl lg:text-6xl">
              Don&apos;t Replace It.{" "}
              <span className="bg-gradient-to-r from-[#B7FF2A] to-[#24C8F5] bg-clip-text text-transparent">
                Revive It.
              </span>
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#A3B1C2] sm:text-lg">
              MicroFix brings precision smartphone and tablet diagnostics right to your doorstep or at our flagship tech hub. Book in 60 seconds, approve transparent repair quotes before work begins, and pay securely via Cash or verified GCash.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Button asChild size="lg">
                <Link href="/customer/book">
                  Book a Repair
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href="/services">Explore Services</Link>
              </Button>
            </div>

            {/* Trust Indicators */}
            <div className="mt-10 grid grid-cols-2 gap-4 border-t border-[#A3B1C2]/15 pt-7 sm:grid-cols-4">
              {[
                { icon: ShieldCheck, label: "90-Day Parts Warranty" },
                { icon: BadgeCheck, label: "Quote Approval First" },
                { icon: Wallet, label: "Cash & Verified GCash" },
                { icon: Leaf, label: "Eco-Conscious Repair" },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2 text-xs font-medium text-[#A3B1C2]">
                  <item.icon className="h-4 w-4 shrink-0 text-[#B7FF2A]" />
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </ScrollReveal>

          {/* High-Tech Diagnostic Visual Card */}
          <FloatingTelemetry className="lg:col-span-5">
            <Card className="relative overflow-hidden border-[#24C8F5]/25 bg-gradient-to-b from-[#101F2D] to-[#0B1723] p-6 shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#A3B1C2]/15 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#B7FF2A]/15 text-[#B7FF2A]">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Live Repair Telemetry</p>
                    <p className="text-xs text-[#A3B1C2]">Sample Workflow Preview</p>
                  </div>
                </div>
                <Badge variant="lime">In Progress</Badge>
              </div>

              <div className="mt-5 space-y-3.5">
                {[
                  { step: "Technician Dispatched", detail: "Assigned • Home Service Pin Verified", done: true },
                  { step: "Hardware Diagnosis Complete", detail: "OLED Digitizer & Battery Health 71%", done: true },
                  { step: "Customer Approved Quotation", detail: "₱4,800.00 • Approved before repair", done: true },
                  { step: "Precision Assembly & QA Test", detail: "True Tone + Waterproof Seal Check", done: false },
                ].map((row) => (
                  <div
                    key={row.step}
                    className="flex items-start gap-3 rounded-xl border border-[#A3B1C2]/10 bg-[#050D15]/70 p-3"
                  >
                    <CheckCircle2
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        row.done ? "text-[#B7FF2A]" : "text-[#24C8F5]"
                      }`}
                    />
                    <div>
                      <p className="text-xs font-semibold text-[#F5F8FC]">{row.step}</p>
                      <p className="text-[11px] text-[#A3B1C2]">{row.detail}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex items-center justify-between rounded-xl bg-[#0B1723] px-4 py-3 text-xs">
                <span className="text-[#A3B1C2]">Payment Options</span>
                <span className="font-semibold text-[#24C8F5]">Cash • GCash Verified</span>
              </div>
            </Card>
          </FloatingTelemetry>
        </div>
      </section>

      {/* Supported Brands Strip */}
      <section className="border-y border-[#A3B1C2]/15 bg-[#0B1723]/80 py-7">
        <ScrollReveal className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8" y={12}>
          <p className="mb-4 text-center text-xs font-semibold uppercase tracking-[0.2em] text-[#A3B1C2]">
            Supported Smart Device Brands
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-semibold text-[#F5F8FC]/75">
            {SUPPORTED_BRANDS.map((brand) => (
              <span key={brand} className="transition-colors hover:text-[#B7FF2A]">
                {brand}
              </span>
            ))}
          </div>
        </ScrollReveal>
      </section>

      {/* Three-Step Workflow */}
      <section id="workflow" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <ScrollReveal className="mx-auto max-w-2xl text-center">
          <Badge variant="lime" className="mb-3">
            Streamlined Process
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            How MicroFix Revives Your Device
          </h2>
          <p className="mt-3 text-sm text-[#A3B1C2] sm:text-base">
            From booking to verified payment, every milestone is tracked with zero guesswork.
          </p>
        </ScrollReveal>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            {
              num: "01",
              title: "Book & Pin Your Location",
              desc: "Register your device, select one or multiple repair services, and choose Walk-In or pin your Home Service address on our interactive map.",
              icon: MapPin,
            },
            {
              num: "02",
              title: "Diagnose & Approve Quote",
              desc: "Your assigned technician inspects the device and sends an itemized quotation. Work starts only after your explicit approval.",
              icon: Wrench,
            },
            {
              num: "03",
              title: "Track Live & Pay Securely",
              desc: "Monitor real-time repair milestones, inspect before/after photos, and settle via Cash or admin-verified GCash transfer.",
              icon: ShieldCheck,
            },
          ].map((item, idx) => (
            <ScrollReveal key={item.num} delay={idx * 0.1}>
              <HoverLift className="h-full">
                <Card className="relative h-full overflow-hidden p-6 transition-colors hover:border-[#24C8F5]/40">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#24C8F5]/15 text-[#24C8F5]">
                      <item.icon className="h-5 w-5" />
                    </div>
                    <span className="text-2xl font-black text-[#A3B1C2]/25">{item.num}</span>
                  </div>
                  <h3 className="text-lg font-semibold text-[#F5F8FC]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#A3B1C2]">{item.desc}</p>
                </Card>
              </HoverLift>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* Repair Categories */}
      <section className="border-t border-[#A3B1C2]/15 bg-[#0B1723]/50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <Badge variant="cyan" className="mb-3">
                Transparent Catalog
              </Badge>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Popular Repair Services
              </h2>
              <p className="mt-2 text-sm text-[#A3B1C2]">
                Estimated pricing in PHP. Final pricing is always confirmed by your technician&apos;s quotation.
              </p>
            </div>
            <Button asChild variant="secondary">
              <Link href="/services">
                View All Services
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </ScrollReveal>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featuredServices.map((srv, idx) => (
              <ScrollReveal key={srv.id} delay={(idx % 4) * 0.07}>
                <HoverLift className="h-full">
                  <Card className="flex h-full flex-col justify-between p-5 transition-colors hover:border-[#B7FF2A]/40">
                    <div>
                      <Badge variant="default" className="mb-3 text-[11px]">
                        {srv.category}
                      </Badge>
                      <h3 className="text-base font-semibold text-[#F5F8FC]">{srv.name}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#A3B1C2]">
                        {srv.description}
                      </p>
                    </div>
                    <div className="mt-5 flex items-center justify-between border-t border-[#A3B1C2]/10 pt-3.5">
                      <span className="text-base font-bold text-[#B7FF2A]">
                        {formatPHP(srv.estimated_price)}
                      </span>
                      <span className="flex items-center gap-1 text-xs text-[#A3B1C2]">
                        <Clock className="h-3.5 w-3.5 text-[#24C8F5]" />
                        ~{srv.estimated_duration_minutes}m
                      </span>
                    </div>
                  </Card>
                </HoverLift>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Walk-In vs Home Service */}
      <section id="modes" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <ScrollReveal className="mx-auto max-w-2xl text-center">
          <Badge variant="lime" className="mb-3">
            Flexible Service Modes
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Walk-In Hub or Home Dispatch
          </h2>
        </ScrollReveal>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <ScrollReveal delay={0.05}>
            <HoverLift className="h-full">
              <Card className="h-full border-[#A3B1C2]/20 p-7">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#24C8F5]/15 text-[#24C8F5]">
                  <Building2 className="h-6 w-6" />
                </div>
                <h3 className="text-2xl font-bold">Walk-In Service</h3>
                <p className="mt-2 text-sm text-[#A3B1C2]">
                  Visit our flagship MicroFix repair lab equipped with micro-soldering stations, ultrasonic cleaners, and OEM parts inventory.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-[#F5F8FC]/90">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#24C8F5]" />
                    2F CyberTech Hub, Ayala Avenue, Makati City
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#24C8F5]" />
                    Mon–Sat 9:00 AM – 7:00 PM | Sun 10:00 AM – 5:00 PM
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#24C8F5]" />
                    Ideal for board-level micro-soldering &amp; water damage recovery
                  </li>
                </ul>
              </Card>
            </HoverLift>
          </ScrollReveal>

          <ScrollReveal delay={0.14}>
            <HoverLift className="h-full">
              <Card className="h-full border-[#B7FF2A]/30 bg-gradient-to-br from-[#101F2D] to-[#0B1723] p-7">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#B7FF2A]/15 text-[#B7FF2A]">
                  <Home className="h-6 w-6" />
                </div>
                <h3 className="text-2xl font-bold">On-Demand Home Service</h3>
                <p className="mt-2 text-sm text-[#A3B1C2]">
                  Pin your exact location on our interactive map and let a vetted MicroFix technician come to your home, condo, or office.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-[#F5F8FC]/90">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#B7FF2A]" />
                    Interactive map pin + landmark instructions
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#B7FF2A]" />
                    RLS-protected coordinates shared only with your assigned tech
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#B7FF2A]" />
                    Pay directly in Cash or upload GCash transfer receipt
                  </li>
                </ul>
              </Card>
            </HoverLift>
          </ScrollReveal>
        </div>
      </section>

      {/* Demo Testimonials */}
      <section className="border-t border-[#A3B1C2]/15 bg-[#0B1723]/50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal className="mb-10 flex flex-col items-center text-center">
            <Badge variant="default" className="mb-3">
              Demo Customer Reviews
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight">
              Trusted by Everyday Device Owners
            </h2>
            <p className="mt-2 text-xs text-[#A3B1C2]">
              Sample testimonials provided for academic demonstration.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {DEMO_TESTIMONIALS.map((t, idx) => (
              <ScrollReveal key={t.name} delay={idx * 0.1}>
                <HoverLift className="h-full">
                  <Card className="h-full">
                    <CardContent className="p-6">
                      <div className="mb-3 flex gap-1 text-[#B7FF2A]">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star key={i} className="h-4 w-4 fill-current" />
                        ))}
                      </div>
                      <p className="text-sm leading-relaxed text-[#F5F8FC]/90">
                        &ldquo;{t.quote}&rdquo;
                      </p>
                      <div className="mt-5 border-t border-[#A3B1C2]/10 pt-3">
                        <p className="text-sm font-semibold">{t.name}</p>
                        <p className="text-xs text-[#A3B1C2]">
                          {t.device} • {t.mode}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                </HoverLift>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-4xl px-4 py-20 sm:px-6 lg:px-8">
        <ScrollReveal className="mb-10 text-center">
          <Badge variant="cyan" className="mb-3">
            Questions &amp; Answers
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight">Frequently Asked Questions</h2>
        </ScrollReveal>
        <ScrollReveal delay={0.08}>
          <FaqAccordion />
        </ScrollReveal>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <ScrollReveal>
          <div className="rounded-3xl border border-[#B7FF2A]/25 bg-gradient-to-r from-[#101F2D] via-[#0B1723] to-[#101F2D] p-8 text-center sm:p-12">
            <Cpu className="mx-auto mb-4 h-10 w-10 text-[#B7FF2A]" />
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Ready to Revive Your Smart Device?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-[#A3B1C2] sm:text-base">
              Create your free customer account in seconds, register your phone or tablet, and schedule a walk-in or home-service repair today.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg">
                <Link href="/register">
                  Get Started Free
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href="/login">Sign In to Portal</Link>
              </Button>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#A3B1C2]/15 bg-[#0B1723] py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-[#A3B1C2] sm:flex-row sm:px-6 lg:px-8">
          <BrandLogo />
          <p>
            © {new Date().getFullYear()} MicroFix Smart Device Repair Platform. Don&apos;t Replace It. Revive It.
          </p>
          <div className="flex gap-5">
            <Link href="/services" className="hover:text-[#F5F8FC]">
              Services
            </Link>
            <Link href="/login" className="hover:text-[#F5F8FC]">
              Portal Login
            </Link>
            <Link href="/register" className="hover:text-[#F5F8FC]">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
