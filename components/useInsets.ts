"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Insets } from "@/lib/engine/stage";

/** Height of something that lies on top of the picture. Next to the picture it takes nothing away. */
function covered(element: HTMLElement | null): number {
  return element && element.offsetLeft === 0 ? element.offsetHeight : 0;
}

/** Measures what lies over the top and the bottom of a canvas, so the bouquet can stay clear of it. */
export function useInsets() {
  const topRef = useRef<HTMLElement>(null);
  const bottomRef = useRef<HTMLElement>(null);
  const [insets, setInsets] = useState<Insets>({ top: 0, bottom: 0 });

  useLayoutEffect(() => {
    const measure = () => {
      const top = covered(topRef.current);
      const bottom = covered(bottomRef.current);
      setInsets((now) => (now.top === top && now.bottom === bottom ? now : { top, bottom }));
    };
    const observer = new ResizeObserver(measure);
    if (topRef.current) observer.observe(topRef.current);
    if (bottomRef.current) observer.observe(bottomRef.current);
    return () => observer.disconnect();
  }, []);

  return { topRef, bottomRef, insets };
}
