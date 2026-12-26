import { RESOLUTIONS, getResolution } from "@/lib/bouquet/catalog";
import type { ResolutionId } from "@/lib/bouquet/types";
import controls from "./controls.module.css";

type Props = {
  /** Without one, the resolution is normal. */
  value: ResolutionId | undefined;
  onChange(resolution: ResolutionId): void;
  "aria-labelledby"?: string;
};

/** Large characters on the left, small ones on the right. What surrounds it gives it a name. */
export function ResolutionSlider({ value, onChange, ...label }: Props) {
  const current = getResolution(value);
  return (
    <input
      {...label}
      type="range"
      className={controls.slider}
      min={0}
      max={RESOLUTIONS.length - 1}
      value={RESOLUTIONS.indexOf(current)}
      aria-valuetext={current.name}
      onChange={(event) => onChange(RESOLUTIONS[event.target.valueAsNumber].id)}
    />
  );
}
