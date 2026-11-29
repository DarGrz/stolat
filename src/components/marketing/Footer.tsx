import Link from "next/link";
import Image from "next/image";
import { MusicalNoteIcon, ChevronRightIcon } from "@heroicons/react/24/solid";
import { Logo } from "@/components/ui/Logo";
import { APP_CONFIG, LEGAL_ADDRESS, LEGAL_ENTITY, formatPricePln } from "@/lib/config";
import { CookieSettingsLink } from "@/components/consent/CookieSettingsLink";

export function Footer() {
  return (
    <footer className="relative bg-navy-bokeh border-t border-[#395064]/60 py-10 text-white overflow-hidden">
      <div className="max-w-7xl w-[92%] mx-auto flex flex-col md:flex-row items-center justify-between gap-8 relative z-10">
        <div className="flex flex-col items-center md:items-start">
          <Logo className="h-12 w-auto" showSubtitle />
          <div className="mt-4 flex flex-wrap justify-center md:justify-start gap-x-4 gap-y-1.5 text-xs text-white/75">
            <Link href="/jak-to-dziala" className="hover:text-[#e8c98b] transition-colors">
              Jak to działa
            </Link>
            <Link href="/przyklady" className="hover:text-[#e8c98b] transition-colors">
              Przykłady
            </Link>
            <Link href="/faq" className="hover:text-[#e8c98b] transition-colors">
              FAQ
            </Link>
            <Link href="/kontakt" className="hover:text-[#e8c98b] transition-colors">
              Kontakt
            </Link>
            <Link href="/regulamin" className="hover:text-[#e8c98b] transition-colors">
              Regulamin
            </Link>
            <Link href="/polityka-prywatnosci" className="hover:text-[#e8c98b] transition-colors">
              Polityka prywatności
            </Link>
            <CookieSettingsLink className="hover:text-[#e8c98b] transition-colors" />
          </div>
          <p className="mt-3 text-[11px] text-white/50 text-center md:text-left">
            {LEGAL_ENTITY.name} · {LEGAL_ADDRESS} · NIP {LEGAL_ENTITY.nip}
          </p>
        </div>

        <div className="text-center flex flex-col items-center gap-3.5">
          <h2 className="text-xl sm:text-2xl font-bold text-white">
            Stwórz wyjątkowy muzyczny prezent już dziś!
          </h2>
          <Link href="/#zamow" className="btn-gold px-7 py-3.5 text-base sm:text-lg">
            <MusicalNoteIcon className="h-5 w-5" />
            <span>Stwórz piosenkę za {formatPricePln()}</span>
            <ChevronRightIcon className="h-5 w-5" />
          </Link>
          <p className="text-sm text-[#e8c98b]/90">
            Kontakt:{" "}
            <a
              href={`mailto:${APP_CONFIG.supportEmail}`}
              className="underline hover:text-white transition-colors"
            >
              {APP_CONFIG.supportEmail}
            </a>
          </p>
        </div>

        <div className="hidden lg:block relative w-56 h-28 rounded-xl overflow-hidden celebration-mask">
          <Image
            src="/images/hero-celebration.jpg"
            alt="Kieliszki szampana i złoty prezent"
            fill
            className="object-cover object-right-bottom"
            sizes="224px"
          />
        </div>
      </div>
    </footer>
  );
}
