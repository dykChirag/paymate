import "@paymate/ui/styles.css";
import "./customer.css";
import type { ReactNode } from "react";

export const metadata = { title: "PAYMATE.AI | Customer support" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
