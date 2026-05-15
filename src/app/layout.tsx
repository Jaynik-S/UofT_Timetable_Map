import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UofT Building Timetable",
  description: "Unofficial UofT building-level timetable viewer"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
