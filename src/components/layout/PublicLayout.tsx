"use client";

import type { ReactNode } from "react";
import PublicNavbar from "./PublicNavbar";
import PublicFooter from "./PublicFooter";

type LayoutVariant = "default" | "capsule" | "glass";

interface PublicLayoutProps {
  children: ReactNode;
  /**
   * "capsule" is the landing page's HUD theme; "glass" is the inner-page
   * theme. Both share the marketing header and footer.
   */
  variant?: LayoutVariant;
}

export default function PublicLayout({ children, variant = "default" }: PublicLayoutProps) {
  const capsule = variant === "capsule";
  const glass = variant === "glass";
  const darkMono = capsule || glass;
  const shell = capsule ? "capsule-page" : glass ? "glass-page" : "bg-background";

  return (
    <div className={`min-h-screen flex flex-col ${shell}`}>
      <PublicNavbar variant={darkMono ? "capsule" : "default"} />
      <main className={capsule || glass ? "flex-1" : "flex-1 pt-[88px]"}>{children}</main>
      <PublicFooter variant={darkMono ? "capsule" : "default"} />
    </div>
  );
}
