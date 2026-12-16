import type { Metadata, Viewport } from "next";
import { Cinzel, Cormorant_Garamond, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";
import Shell from "@/components/Shell";

const cinzel = Cinzel({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-cinzel" });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], variable: "--font-cormorant" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "Sundial — your Solana wallet, in plain English",
  description: "Talk to a crew of AI agents that research tokens, swap through Jupiter, send, and keep your wallet safe on Solana. You approve every move.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  metadataBase: new URL("https://www.sundial-sol.com"),
  openGraph: { type: "website", url: "/", siteName: "Sundial", title: "Sundial — your Solana wallet, in plain English", description: "AI agents that research, swap and send on Solana. Nothing moves unless you approve.", images: [{ url: "/og.jpg", width: 1500, height: 500, alt: "Sundial: your wallet, in plain English" }] },
  twitter: { card: "summary_large_image", site: "@SundialSol", creator: "@SundialSol", title: "Sundial — your Solana wallet, in plain English", description: "AI agents that research, swap and send on Solana. Nothing moves unless you approve.", images: ["/og.jpg"] },
};
export const viewport: Viewport = { themeColor: "#f3eadb", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${cinzel.variable} ${cormorant.variable} ${inter.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
