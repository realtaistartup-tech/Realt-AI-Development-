"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";

/** Unsplash photos (free for commercial use), requested at full sharpness. */
const unsplash = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1600&q=80`;

/** The Realt AI Work logo comes first (a light and a dark version that follow the theme), then the photos. */
const PHOTOS = [
  {
    key: "logo",
    src: "/images/work/realt-ai-work-dark.png",
    srcLight: "/images/work/realt-ai-work-light.png",
    position: "center",
  },
  { key: "skyscrapers", src: unsplash("photo-1486406146926-c627a92ad1ab"), position: "center" },
  { key: "viewing", src: unsplash("photo-1758691736979-ff263c04b3d1"), position: "70% 50%" },
  { key: "site", src: unsplash("photo-1565862452829-e33c0b781ea3"), position: "center" },
  { key: "keys", src: unsplash("photo-1733244766159-f58f4184fd38"), position: "center" },
] as const;

/** Same rhythm as the hero carousel at the top of the page. */
const INTERVAL_MS = 5000;
/** Horizontal swipe distance in px that counts as a swipe. */
const SWIPE_PX = 40;

/** Right-hand side of the Realt AI Work section: a square, auto-playing photo carousel. */
export function WorkPhotos() {
  const t = useTranslations("home.work.images");
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % PHOTOS.length), INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [paused, index]);

  return (
    <div
      className="hover-pop motion-ok relative aspect-square w-full overflow-hidden rounded-2xl border border-border bg-neutral-100 shadow-lg dark:bg-black"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(event) => {
        touchX.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        const start = touchX.current;
        const end = event.changedTouches[0]?.clientX;
        touchX.current = null;
        if (start === null || end === undefined || Math.abs(end - start) < SWIPE_PX) return;
        const step = end < start ? 1 : -1;
        setIndex((i) => (i + step + PHOTOS.length) % PHOTOS.length);
      }}
    >
      {PHOTOS.map((photo, i) => {
        const fade = `motion-ok object-cover transition-opacity duration-1000 ${i === index ? "opacity-100" : "opacity-0"}`;
        const common = {
          fill: true,
          sizes: "(min-width: 1024px) 520px, 100vw",
          style: { objectPosition: photo.position },
          "aria-hidden": i !== index,
        };
        if (!("srcLight" in photo)) return <Image key={photo.key} src={photo.src} alt={t(photo.key)} className={fade} {...common} />;
        // The logo has one version per theme: the light one in light mode, the dark one in dark mode.
        return (
          <span key={photo.key}>
            <Image src={photo.srcLight} alt={t(photo.key)} className={`${fade} dark:hidden`} priority {...common} />
            <Image src={photo.src} alt={t(photo.key)} className={`${fade} hidden dark:block`} priority {...common} />
          </span>
        );
      })}

      <div className="absolute inset-x-0 bottom-4 flex justify-center gap-2">
        {PHOTOS.map((photo, i) => (
          <button
            key={photo.key}
            type="button"
            aria-label={t(photo.key)}
            aria-current={i === index}
            onClick={() => setIndex(i)}
            className={`h-2 rounded-full transition-all ${
              // On the light logo, white dots would disappear: dark dots in light mode while it shows.
              index === 0
                ? i === index
                  ? "w-6 bg-neutral-900 dark:bg-white"
                  : "w-2 bg-neutral-900/30 hover:bg-neutral-900/50 dark:bg-white/60 dark:hover:bg-white/80"
                : i === index
                  ? "w-6 bg-white"
                  : "w-2 bg-white/60 hover:bg-white/80"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
