import type { Metadata } from "next";
import { Snow } from "@/app/components/Festive";
import "./globals.css";

export const metadata: Metadata = {
  title: "Katie Garrett",
  description: "Photos by date.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        {children}
        <Snow />
      </body>
    </html>
  );
}
