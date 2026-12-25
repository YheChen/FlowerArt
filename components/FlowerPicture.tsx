"use client";

import { useEffect, useRef } from "react";
import type { ColorId, FlowerId } from "@/lib/bouquet/types";
import { requestPicture } from "@/lib/client/pictures";
import styles from "./FlowerPicture.module.css";

type Props = { flower: FlowerId; color: ColorId; className?: string };

/** One flower made of characters. It fills a square as wide as the space it gets. */
export function FlowerPicture({ flower, color, className }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const target = canvas.current;
    const box = target?.parentElement;
    if (!target || !box) return;
    let cancel = () => {};
    const observer = new ResizeObserver(() => {
      const dpr = window.devicePixelRatio || 1;
      cancel();
      cancel = () => {};
      if (box.clientWidth === 0) return;
      cancel = requestPicture(flower, color, Math.floor(box.clientWidth * dpr), (image) => {
        target.width = image.width;
        target.height = image.height;
        target.style.width = `${image.width / dpr}px`;
        target.style.height = `${image.height / dpr}px`;
        target.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
      });
    });
    observer.observe(box);
    return () => {
      observer.disconnect();
      cancel();
    };
  }, [flower, color]);

  return (
    <span className={`${styles.box} ${className ?? ""}`} aria-hidden="true">
      <canvas ref={canvas} width={1} height={1} />
    </span>
  );
}
