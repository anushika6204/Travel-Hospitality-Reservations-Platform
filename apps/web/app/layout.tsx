import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "TripSphere", description: "Travel search and reservations" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
