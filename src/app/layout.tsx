import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://scheme-claim-desk.amplify.app"),
  title: "Scheme Claim Desk",
  description:
    "Reads every brand's scheme circular, checks each invoice against it, and builds the claim with proof for every rupee.",
  openGraph: { siteName: "Scheme Claim Desk", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
