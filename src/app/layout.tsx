import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pravi Intranet",
  description: "Internal portals for Pravi Research"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
