"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Insets } from "@/lib/engine/stage";

/** Measures what lies over the top and the bottom of a canvas, so the bouquet can stay clear of it. */
export function useInsets() {
  const topRef = useRef<HTMLElement>(null);
  const bottomRef = useRef<HTMLElement>(null);
  const [insets, setInsets] = useState<Insets>({ top: 0, bottom: 0 });

  useLayoutEffect(() => {
    const measure = () => {
      const top = topRef.current?.offsetHeight ?? 0;
      const bottom = bottomRef.current?.offsetHeight ?? 0;
      setInsets((now) => (now.top === top && now.bottom === bottom ? now : { top, bottom }));
    };
    const observer = new ResizeObserver(measure);
    if (topRef.current) observer.observe(topRef.current);
    if (bottomRef.current) observer.observe(bottomRef.current);
    return () => observer.disconnect();
  }, []);

  return { topRef, bottomRef, insets };
}
