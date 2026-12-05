import type { SVGProps } from "react";

/** Santa's hat with its pompom, drawn like the Heroicons outline set (24×24, 1.5 stroke). */
export function SantaHatIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" aria-hidden="true" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 16.5C6 10.5 9 5.25 13.5 5.25c2.6 0 4.2 1.7 4.9 4.6.3 1.2.35 2.4.35 3.4" />
      <circle cx="18.75" cy="15" r="1.75" />
      <rect x="3.75" y="16.5" width="15" height="3.75" rx="1.875" />
    </svg>
  );
}
