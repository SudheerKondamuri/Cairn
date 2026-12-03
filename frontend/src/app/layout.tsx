import type { Metadata } from "next";
import "@fontsource-variable/schibsted-grotesk";
import "@fontsource-variable/manrope";
import "./globals.css";
import "./workspace.css";
import "./workbench.css";
import "./app-system.css";
import "./app-legacy.css";
import { display, body, mono } from "@/lib/public-fonts";

export const metadata: Metadata = {
  title: "Cairn — Security Claim Verification & Source Audits",
  description:
    "Audit source snapshots in isolated offline scanners and verify reported security claims inside air-gapped Firecracker microVMs with reproducible proof bundles.",
  openGraph: {
    title: "Cairn — Security Claim Verification & Source Audits",
    description:
      "Audit source snapshots in isolated offline scanners and verify reported security claims inside air-gapped Firecracker microVMs with reproducible proof bundles.",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('cairn-theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}",
          }}
        />
      </head>
      <body className={`${display.variable} ${body.variable} ${mono.variable}`}>
        {children}
      </body>
    </html>
  );
}
