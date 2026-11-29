import "@paymate/ui/styles.css";
import type { ReactNode } from "react";

export const metadata = { title: "PAYMATE.AI | Customer support" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><header><strong>PAYMATE.AI</strong><span>Customer support</span></header><main>{children}</main></body></html>;
}
