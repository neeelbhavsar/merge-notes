import type { Metadata } from "next";
import { Space_Grotesk, Manrope } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space",
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
});

export const metadata: Metadata = {
  title: "Merge Notes | PR Documentation Tool",
  description: "Automatically sync GitHub Pull Requests to Notion with change alerts, file diffs, and impact scores.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={`${spaceGrotesk.variable} ${manrope.variable} antialiased min-h-screen bg-[#0a0a0f] text-white selection:bg-primary/30`}>
        {children}
      </body>
    </html>
  );
}
