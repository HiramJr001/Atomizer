import type { Metadata } from "next";
import { Fraunces, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  weight: ["300", "400", "600", "900"],
  style: ["normal", "italic"],
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  weight: ["300", "400", "500", "700"],
});

export const metadata: Metadata = {
  title: "ATOMIZER — Inteligência de Preços de Perfumaria",
  description:
    "Terminal de inteligência de mercado para perfumes. Preço atual, média histórica e veredito de compra em três mercados: Paraguai, Brasil e EUA.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${fraunces.variable} ${jetbrains.variable}`}>
      <body className="antialiased">
        <nav className="fixed top-0 left-0 right-0 z-50 border-b border-ash/60 bg-void/80 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
            <Link href="/" className="group flex items-center gap-3">
              <span className="inline-block h-2 w-2 rounded-full bg-phosphor led-pulse" />
              <span className="font-mono text-sm tracking-[0.35em] text-bone chroma">
                ATOMIZER
              </span>
              <span className="hidden font-mono text-[10px] tracking-widest text-smoke-text sm:inline">
                v0.1 // MARKET INTEL
              </span>
            </Link>
            <div className="flex items-center gap-6 font-mono text-xs tracking-widest">
              <Link href="/" className="text-smoke-text transition hover:text-phosphor">
                [ BUSCA ]
              </Link>
              <Link href="/vault" className="text-smoke-text transition hover:text-gold">
                [ MY VAULT ]
              </Link>
            </div>
          </div>
        </nav>
        <main className="pt-12">{children}</main>
      </body>
    </html>
  );
}
