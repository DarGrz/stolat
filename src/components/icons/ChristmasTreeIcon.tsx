import type { SVGProps } from "react";

/** A Christmas tree with a star, drawn like the Heroicons outline set (24×24, 1.5 stroke). */
export function ChristmasTreeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" aria-hidden="true" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 1.75l.8 1.6 1.75.25-1.27 1.23.3 1.74L12 5.75l-1.58.82.3-1.74-1.27-1.23 1.75-.25L12 1.75z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8.25 8.25 12.5h2L6.75 16.5h2.5L5.25 20.25h13.5l-4-3.75h2.5l-3.5-4h2L12 8.25z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.75 20.25v2h2.5v-2" />
    </svg>
  );
}
