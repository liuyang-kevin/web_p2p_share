import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "P2P 文件传输",
  description: "零存储 P2P 文件直传工具",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh">
      <body className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 antialiased">
        {children}
      </body>
    </html>
  );
}
