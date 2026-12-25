import type { ReactNode } from "react";

export function Card({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`mb-3 rounded-[20px] border border-line bg-card px-[17px] py-4 ${className}`}>
      {title && (
        <h2 className="mb-3.5 text-[12px] font-bold uppercase tracking-wider text-mut">{title}</h2>
      )}
      {children}
    </div>
  );
}

export function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="my-[9px] flex items-baseline justify-between">
      <span className="text-[14px] text-mut">{k}</span>
      <span className="tnum text-[17px] font-bold">{children}</span>
    </div>
  );
}

export function Unit({ children }: { children: ReactNode }) {
  return <small className="ml-[3px] text-[12px] font-medium text-mut">{children}</small>;
}
