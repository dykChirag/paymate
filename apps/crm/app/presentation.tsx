import type { MouseEvent } from "react";

export function dismissBackdrop(event: MouseEvent<HTMLDialogElement>) {
  // Clicking the ::backdrop sets event.target to the dialog element itself.
  // Clicking inside the dialog content sets target to the specific child clicked.
  if (event.target === event.currentTarget) {
    event.currentTarget.close();
  }
}

export function Spinner({ size = 20 }: { size?: number }) {
  return (
    <span
      className="spinner"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

export function LoadingSurface({ label }: { label: string }) {
  return (
    <div className="loadingSurface" role="status" aria-label={label}>
      <div className="loadingHeader" aria-hidden="true">
        <Spinner size={18} />
        <span>{label}</span>
      </div>
      <div className="skeletonTiles" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <i key={i} />
        ))}
      </div>
      <div className="skeletonLines" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
