"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Dancing_Script } from "next/font/google";
import { MusicalNoteIcon } from "@heroicons/react/24/outline";
import { OrderForm, useOccasionChoices, WIZARD_OCCASION_EVENT } from "@/components/generator/OrderForm";

const script = Dancing_Script({ subsets: ["latin", "latin-ext"], weight: "700", display: "swap", variable: "--script" });

/** Opens the wizard from anywhere on the page; with an occasion it starts at "Dla kogo". */
export const WIZARD_OPEN_EVENT = "slc:wizard-open";
export function openOrderWizard(occasion?: string) {
  window.dispatchEvent(new CustomEvent(WIZARD_OPEN_EVENT, { detail: occasion }));
}

/**
 * In place of the form on the home page (#zamow): the occasion tiles; a tap opens the wizard with
 * that occasion already chosen.
 */
export function OrderStarter() {
  const occasions = useOccasionChoices();
  return <section className="song-form wizard order-starter" id="zamow">
    <h2><MusicalNoteIcon /> Stwórz swoją piosenkę</h2>
    <p className="starter-lead">Na jaką okazję? Wybierz, a resztę stworzymy razem krok po kroku.</p>
    <div className="occasions">
      {occasions.map(({ label, Icon }) => <button type="button" key={label} onClick={() => openOrderWizard(label)}>
        <span><Icon />{label}</span>
      </button>)}
    </div>
  </section>;
}

/** A drag of the sheet further down than this (px) closes it. */
const CLOSE_DRAG = 110;

/**
 * The order wizard: a sheet sliding up from the bottom on phones (98% of the screen, a handle to drag
 * it down), a large centred modal on computers. Every "#zamow" link on the page opens it instead of
 * scrolling. Closing keeps the answers; a pill at the bottom brings the wizard back.
 */
export function OrderWizard() {
  const [open, setOpen] = useState(false);
  /** The form exists from the first opening on, so closing keeps what was chosen. */
  const [firstOccasion, setFirstOccasion] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [drag, setDrag] = useState(0);
  const dragFrom = useRef<number | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  function show(occasion?: string) {
    opener.current = document.activeElement;
    if (firstOccasion === null) setFirstOccasion(occasion ?? "");
    else if (occasion) window.dispatchEvent(new CustomEvent(WIZARD_OCCASION_EVENT, { detail: occasion }));
    if (occasion) setStarted(true);
    if (open) return;
    setOpen(true);
    // Android's back button closes the wizard instead of leaving the page.
    if (!history.state?.slcWizard) history.pushState({ ...history.state, slcWizard: true }, "");
  }
  const showFromPage = useEffectEvent((occasion?: string) => show(occasion));

  const close = useCallback(() => {
    if (history.state?.slcWizard) history.back(); // popstate closes it
    else setOpen(false);
  }, []);

  useEffect(() => {
    const onOpen = (e: Event) => showFromPage((e as CustomEvent<string | undefined>).detail);
    // Capture: runs before the links' own handlers (Next's Link navigates otherwise).
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link) return;
      const url = new URL(link.href, location.href);
      if (url.hash !== "#zamow" || url.origin !== location.origin) return;
      e.preventDefault();
      showFromPage();
    };
    const onPop = () => { if (!history.state?.slcWizard) setOpen(false); };
    window.addEventListener(WIZARD_OPEN_EVENT, onOpen);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    // A link from elsewhere to /#zamow opens the wizard right away.
    let frame = 0;
    if (location.hash === "#zamow") {
      frame = requestAnimationFrame(() => {
        history.replaceState(history.state, "", location.pathname + location.search);
        showFromPage();
      });
    }
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener(WIZARD_OPEN_EVENT, onOpen);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  // While open: the page underneath does not scroll, Escape closes, and the sheet follows the
  // visible viewport (the on-screen keyboard shrinks it on iOS without resizing the page).
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    root.classList.add("slc-wizard-lock");
    const sheet = sheetRef.current;
    sheet?.focus({ preventScroll: true });
    const vv = window.visualViewport;
    const fit = () => {
      if (!sheet || !vv) return;
      sheet.style.setProperty("--vvh", `${vv.height}px`);
      sheet.style.setProperty("--vvt", `${vv.offsetTop}px`);
    };
    fit();
    vv?.addEventListener("resize", fit);
    vv?.addEventListener("scroll", fit);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    const back = opener.current;
    return () => {
      root.classList.remove("slc-wizard-lock");
      vv?.removeEventListener("resize", fit);
      vv?.removeEventListener("scroll", fit);
      document.removeEventListener("keydown", onKey);
      if (back instanceof HTMLElement) back.focus({ preventScroll: true });
    };
  }, [open, close]);

  // The handle and the top bar drag the sheet down (phones).
  const onDragStart = (e: ReactPointerEvent) => {
    const target = e.target as Element;
    if (e.pointerType === "mouse" || target.closest("button") || !target.closest(".sw-handle, .sw-top")) return;
    if (!window.matchMedia("(max-width: 899px)").matches) return; // the modal on computers stays put
    dragFrom.current = e.clientY;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const onDragMove = (e: ReactPointerEvent) => {
    if (dragFrom.current !== null) setDrag(Math.max(0, e.clientY - dragFrom.current));
  };
  const onDragEnd = () => {
    if (dragFrom.current === null) return;
    dragFrom.current = null;
    if (drag > CLOSE_DRAG) close();
    setDrag(0);
  };

  return <div className={`sw-host ${script.variable}`} data-open={open}>
    <div className="sw-backdrop" onClick={close} aria-hidden="true" />
    <div ref={sheetRef} className="sw-sheet" role="dialog" aria-modal="true" aria-label="Stwórz swoją piosenkę" tabIndex={-1}
      inert={!open} data-dragging={drag > 0 || undefined}
      style={drag ? { transform: `translateY(${drag}px)` } : undefined}
      onPointerDown={onDragStart} onPointerMove={onDragMove} onPointerUp={onDragEnd} onPointerCancel={onDragEnd}>
      <div className="sw-handle" aria-hidden="true"><span /></div>
      {firstOccasion !== null && <OrderForm layout="sheet" initialOccasion={firstOccasion || undefined} onClose={close}
        onStep={(s) => { if (s > 0) setStarted(true); }} />}
    </div>
    {!open && started && <button type="button" className="sw-resume wine-button" onClick={() => show()}>
      <MusicalNoteIcon /> Dokończ swoją piosenkę
    </button>}
  </div>;
}
