import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dynamic Skill-Cast | AI Assisted Technical Capability Platform",
  description: "An evidence-led technical capability platform connecting student GitHub work with skill development and better hiring decisions.",
  applicationName: "Dynamic Skill-Cast",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
