import "@paymate/ui/styles.css";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata = { title: "PAYMATE.AI | Operations" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><header><strong>PAYMATE.AI</strong><span>Operations</span></header><nav aria-label="CRM pages"><Link href="/dashboard">Dashboard</Link><Link href="/complaints">Complaints</Link><Link href="/users">Users</Link><Link href="/agent-actions">Agent actions</Link><Link href="/activity">Activity</Link></nav><main>{children}</main></body></html>;
}
