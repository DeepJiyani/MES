import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./palettes.css";
import "./globals.css";
import { AuthProvider } from "@/lib/auth/AuthContext";

// Inter is self-hosted from @fontsource-variable/inter, so builds need no network access.
const inter = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Mill Master MES",
  description: "Mill Master Manufacturing Execution System",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Colour palette: lagoon, iris, plum, teal or violet (see app/palettes.css).
    <html lang="en" data-palette="lagoon">
      <body
        className={`${inter.variable} font-sans antialiased`}
      >
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
