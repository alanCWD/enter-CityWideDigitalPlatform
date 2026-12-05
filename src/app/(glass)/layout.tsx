import "../../styles/glass-theme.css";
import type { ReactNode } from "react";

// Inner marketing pages share the dark glass theme. Keeping this CSS on the
// route group means the capsule homepage does not download it.
export default function GlassLayout({ children }: { children: ReactNode }) {
  return children;
}
