"use client";

import { Info, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** A short explanation: hover, focus or tap the icon. */
export function Tip({ text, label = "More information" }: { text: string; label?: string }) {
  const id = useId();
  const [at, setAt] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const x = Math.max(140, Math.min(window.innerWidth - 140, r.x + r.width / 2));
    setAt({ x, y: r.y > 130 ? r.y - 8 : r.bottom + 8, below: r.y <= 130 });
  };
  return (
    <>
      <button type="button" className="info" aria-label={label} aria-describedby={at ? id : undefined}
        onPointerEnter={(e) => show(e.currentTarget)} onPointerLeave={() => setAt(null)}
        onFocus={(e) => show(e.currentTarget)} onBlur={() => setAt(null)}
        onClick={(e) => show(e.currentTarget)} onKeyDown={(e) => e.key === "Escape" && setAt(null)}>
        <Info size={18} aria-hidden />
      </button>
      {at && (
        <span role="tooltip" id={id} className={at.below ? "tip below" : "tip"} style={{ left: at.x, top: at.y }}>{text}</span>
      )}
    </>
  );
}

/** A longer explanation in a popup. With `text`, the trigger shows words next to the icon. */
export function More({ title, text, icon, children }: {
  title: string;
  text?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // the popup lives in <body>: triggers sit inside headings and paragraphs, which cannot contain it
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <>
      <button type="button" className={text ? "info wordy" : "info"} aria-label={text ? undefined : title}
        onClick={() => dialog.current?.showModal()}>
        {icon ?? <Info size={18} aria-hidden />} {text}
      </button>
      {mounted && createPortal(
        <dialog ref={dialog} className="popup" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
          <div>
            <button type="button" className="close" aria-label="Close" onClick={() => dialog.current?.close()}><X size={20} aria-hidden /></button>
            <h2>{title}</h2>
            {children}
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
