import { KEY_STEP, type Camera } from "./camera";

/** Radius of the surface that follows the pointer, in world units. */
const GRIP = 1.3;
const FLICK_MS = 90;
/** A press that is shorter and moves less than this is a tap, in ms and CSS pixels. */
const TAP_MS = 500;
const TAP_REACH = 8;
const MAX_SPIN = 9;

export type InputTarget = {
  camera: Camera;
  /** CSS pixels per world unit, so a drag moves the flowers exactly as far as the pointer. */
  pixelsPerUnit(): number;
  /** Something moved, a new frame is needed. */
  changed(): void;
  /** The person took over. Scripted camera moves stop here. */
  taken(): void;
  tapped(): void;
};

type Sample = { x: number; y: number; t: number };

/** Connects drag, flick and arrow keys to the camera. Enter and space count as a tap. Returns a function that disconnects it. */
export function attachInput(canvas: HTMLElement, target: InputTarget): () => void {
  let pointer = -1;
  let trail: Sample[] = [];
  let pressed: Sample = { x: 0, y: 0, t: 0 };
  let strayed = false;

  const down = (event: PointerEvent) => {
    if (pointer !== -1 || (event.pointerType === "mouse" && event.button !== 0)) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    canvas.dataset.grabbed = "";
    pressed = { x: event.clientX, y: event.clientY, t: event.timeStamp };
    strayed = false;
    trail = [pressed];
    target.taken();
    target.camera.grab();
  };

  const move = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return;
    const before = trail[trail.length - 1];
    const unit = Math.max(1, target.pixelsPerUnit() * GRIP);
    target.camera.drag((event.clientX - before.x) / unit, (event.clientY - before.y) / unit);
    trail.push({ x: event.clientX, y: event.clientY, t: event.timeStamp });
    if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > TAP_REACH) strayed = true;
    while (trail.length > 2 && event.timeStamp - trail[0].t > FLICK_MS) trail.shift();
    target.changed();
  };

  const up = (event: PointerEvent) => {
    if (event.pointerId !== pointer) return;
    pointer = -1;
    delete canvas.dataset.grabbed;
    const first = trail[0];
    const last = trail[trail.length - 1];
    const seconds = (last.t - first.t) / 1000;
    let yaw = 0;
    let pitch = 0;
    // A pause before letting go means the person wants the bouquet to stay there.
    if (event.type === "pointerup" && seconds > 0.01 && event.timeStamp - last.t < FLICK_MS) {
      const unit = Math.max(1, target.pixelsPerUnit() * GRIP);
      yaw = Math.max(-MAX_SPIN, Math.min(MAX_SPIN, (last.x - first.x) / unit / seconds));
      pitch = Math.max(-2, Math.min(2, (last.y - first.y) / unit / seconds));
    }
    const tapped = event.type === "pointerup" && !strayed && event.timeStamp - pressed.t < TAP_MS;
    target.camera.release(tapped ? 0 : yaw, tapped ? 0 : pitch);
    target.changed();
    if (tapped) target.tapped();
  };

  const key = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!event.repeat) target.tapped();
      return;
    }
    let step = 0;
    if (event.key === "ArrowLeft") step = -KEY_STEP;
    if (event.key === "ArrowRight") step = KEY_STEP;
    if (step === 0) return;
    event.preventDefault();
    target.taken();
    target.camera.nudge(step);
    target.changed();
  };

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("keydown", key);
  return () => {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.removeEventListener("keydown", key);
  };
}
