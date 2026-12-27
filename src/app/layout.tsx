import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { ToastProvider } from "@/components/ui/ToastRegion";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "KapanTransfer: Tagih Tanpa Sungkan, Cair Lebih Cepat",
    template: "%s | KapanTransfer",
  },
  description:
    "Auto-tagih dan pengingat piutang via WhatsApp dan Email untuk freelancer kreatif, tech, dan agensi kecil di Indonesia.",
  icons: {
    icon: [
      { url: "/brand/favicon-32.svg", type: "image/svg+xml", sizes: "32x32" },
      { url: "/brand/favicon-16.svg", type: "image/svg+xml", sizes: "16x16" },
    ],
    shortcut: "/brand/favicon-32.svg",
  },
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem("kt-theme");
    if (saved === "dark" || saved === "light") {
      document.documentElement.setAttribute("data-theme", saved);
    } else {
      document.documentElement.setAttribute("data-theme", "light");
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      data-theme="light"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
