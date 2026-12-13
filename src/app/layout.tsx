import type { Metadata } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "MicroFix — Smart Device Repair & On-Demand Technician Dispatch",
    template: "%s | MicroFix",
  },
  description:
    "Don't Replace It. Revive It. Professional walk-in and home-service smartphone & tablet repair management, live tracking, transparent quotations, and verified Cash & GCash payments.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#050D15] text-[#F5F8FC] antialiased selection:bg-[#B7FF2A] selection:text-[#050D15]">
        {children}
        <Toaster
          theme="dark"
          position="top-right"
          toastOptions={{
            style: {
              background: "#101F2D",
              border: "1px solid rgba(163, 177, 194, 0.2)",
              color: "#F5F8FC",
            },
          }}
        />
      </body>
    </html>
  );
}
