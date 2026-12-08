"use client";

import type { MouseEvent, ReactNode } from "react";

import { CONTACT_EMAIL } from "@/lib/site";

type Props = {
  subject?: string;
  className?: string;
  children: ReactNode;
};

const enc = encodeURIComponent;

/**
 * A link that opens a new email to us in the place people most likely write from:
 * - Edge on a computer: Outlook on the web
 * - Safari on a Mac: the Mail app (mailto)
 * - other browsers on a computer (Chrome, Firefox, Opera…): Gmail on the web
 * - phones and tablets: the phone's own mail app (mailto), which is Mail on an
 *   iPhone and usually Gmail on Samsung and other Android phones
 * The link itself stays a plain mailto, so it still works without JavaScript
 * and "copy email address" still copies the address.
 */
export function ContactEmailLink({ subject, className, children }: Props) {
  const mailto = `mailto:${CONTACT_EMAIL}${subject ? `?subject=${enc(subject)}` : ""}`;

  function open(event: MouseEvent<HTMLAnchorElement>) {
    // Let ctrl/cmd-click and middle-click behave as usual.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    const ua = navigator.userAgent;
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
    if (isMobile) return;

    let url: string | null = null;
    if (/Edg\//.test(ua)) {
      url = `https://outlook.live.com/mail/0/deeplink/compose?to=${enc(CONTACT_EMAIL)}${subject ? `&subject=${enc(subject)}` : ""}`;
    } else if (/Safari\//.test(ua) && !/Chrome\/|Chromium\/|CriOS|Firefox\//.test(ua)) {
      url = null; // Safari on a Mac: the Mail app
    } else {
      url = `https://mail.google.com/mail/?view=cm&fs=1&to=${enc(CONTACT_EMAIL)}${subject ? `&su=${enc(subject)}` : ""}`;
    }
    if (!url) return;
    event.preventDefault();
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <a href={mailto} onClick={open} className={className}>
      {children}
    </a>
  );
}
