import type { Metadata } from "next";
import { Overpass, Overpass_Mono } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import ThemeProvider from "@/components/ui/ThemeProvider";

const overpass = Overpass({ subsets: ["latin"], variable: "--font-overpass", display: "swap" });
const overpassMono = Overpass_Mono({ subsets: ["latin"], variable: "--font-overpass-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Waystone: live freight tracking, marked every 30 km",
  description:
    "Waystone tracks every truck from a phone link, splits each route into 30 km segments, and tells dispatch when something goes wrong.",
};

const themeScript = `try{if(localStorage.getItem("waystone-theme")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${overpass.variable} ${overpassMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
