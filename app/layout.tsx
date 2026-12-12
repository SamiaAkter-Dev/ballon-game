import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nishat Pop Fiesta",
  description: "A colorful, fast-paced balloon popping arcade game.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
