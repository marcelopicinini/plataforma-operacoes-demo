import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import LayoutShell from "@/components/layout/LayoutShell";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const TITULO = "Plataforma de Operações Industriais · demonstração";
const DESCRICAO =
  "Manutenção industrial e conformidade NR-12: chamados, preventivas, MTBF/MTTR, parada programada e plano de ação. Next.js + Supabase, com dados fictícios.";

export const metadata: Metadata = {
  metadataBase: new URL("https://plataforma-operacoes-industriais.vercel.app"),
  title: TITULO,
  description: DESCRICAO,
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "/",
    siteName: "Operações Industriais",
    title: TITULO,
    description: DESCRICAO,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Tela inicial do módulo de Manutenção" }],
  },
  twitter: { card: "summary_large_image", title: TITULO, description: DESCRICAO, images: ["/og.png"] },

  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Operações Industriais" },

  icons: { icon: [{ url: "/icone.svg", type: "image/svg+xml" }] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0e1014" },
    { media: "(prefers-color-scheme: light)", color: "#f7f8fa" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {

  return (
    <html
      lang="pt-BR"
      className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}

      suppressHydrationWarning
    >
      <head>

        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('plataforma.largura')==='compacto')document.documentElement.dataset.largura='compacto';var t=localStorage.getItem('plataforma.tema');if(t==='claro'||(t==='sistema'&&window.matchMedia&&!window.matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.remove('dark')}catch(e){}`,
          }}
        />
      </head>

      <body className="flex min-h-full">
        <LayoutShell>{children}</LayoutShell>
      </body>
    </html>
  );
}
