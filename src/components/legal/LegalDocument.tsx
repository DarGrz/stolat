import React from "react";

export function LegalDocument({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-[#fffaf2] border border-[#e6d6bd] p-6 sm:p-8 space-y-8 text-sm leading-relaxed text-[#2b3545]">
      {children}
    </div>
  );
}

export function LegalSection({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="space-y-3 scroll-mt-24">
      <h2 className="text-base sm:text-lg font-extrabold text-[#101a2b]">{title}</h2>
      {children}
    </section>
  );
}

export function LegalList({ children }: { children: React.ReactNode }) {
  return <ol className="list-decimal pl-5 space-y-2 marker:font-semibold marker:text-[#8e5419]">{children}</ol>;
}

export function LegalBullets({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc pl-5 space-y-1.5 marker:text-[#8e5419]">{children}</ul>;
}
