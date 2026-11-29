import "./crm.css";
import Workspace from "./workspace";
import type { ReactNode } from "react";
export const metadata = { title: "Paymate.ai | Operations" };
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Workspace>{children}</Workspace>
      </body>
    </html>
  );
}
