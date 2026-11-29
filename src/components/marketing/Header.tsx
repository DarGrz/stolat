import Link from "next/link";
import { MusicalNoteIcon } from "@heroicons/react/24/solid";
import { Logo } from "@/components/ui/Logo";

export function Header() {
  return (
    <header className="w-full overflow-x-clip bg-[#081827]/95 text-white border-b border-[#395064]/80 sticky top-0 z-40 backdrop-blur-md">
      <nav className="max-w-7xl w-full px-3 sm:px-6 mx-auto flex items-center justify-between gap-2 sm:gap-6 min-h-[64px] sm:min-h-[74px]">
        <Link href="/" aria-label="StoLatCi.pl – Strona główna" className="shrink-0">
          <Logo className="h-6 sm:h-10 w-auto" />
        </Link>

        <div className="hidden lg:flex items-center gap-7 text-[15px] font-medium text-white/90">
          <Link href="/#jak" className="hover:text-[#e8c98b] transition-colors whitespace-nowrap">
            Jak to działa?
          </Link>
          <Link href="/#przyklady" className="hover:text-[#e8c98b] transition-colors whitespace-nowrap">
            Przykłady
          </Link>
          <Link href="/#dla-kogo" className="hover:text-[#e8c98b] transition-colors whitespace-nowrap">
            Dla kogo?
          </Link>
          <Link href="/#faq" className="hover:text-[#e8c98b] transition-colors whitespace-nowrap">
            Pytania i odpowiedzi
          </Link>
        </div>

        <Link
          href="/#zamow"
          className="btn-gold text-xs sm:text-[15px] px-3 py-2 sm:px-5 sm:py-2.5 shrink-0 whitespace-nowrap"
        >
          <MusicalNoteIcon className="h-4 w-4 shrink-0" />
          <span>Stwórz piosenkę</span>
        </Link>
      </nav>
    </header>
  );
}
