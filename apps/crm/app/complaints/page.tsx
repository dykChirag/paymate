import { Suspense } from "react";
import Records from "../records";
export default function Page() {
  return (
    <Suspense>
      <Records kind="complaint" />
    </Suspense>
  );
}
