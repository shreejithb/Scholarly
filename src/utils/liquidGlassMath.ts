export interface ScrollStateInput {
  scrollTop: number;
  lastScrollTop: number;
  isMinimized: boolean;
  deadzoneDown?: number;
  deadzoneUp?: number;
  expandThresholdTop?: number;
}

/**
 * Computes whether the floating mobile bottom tab bar should minimize into a compact
 * 52px active-icon glass capsule on downward scroll.
 */
export function computeTabBarMinimized({
  scrollTop,
  lastScrollTop,
  isMinimized,
  deadzoneDown = 8,
  deadzoneUp = 6,
  expandThresholdTop = 48,
}: ScrollStateInput): boolean {
  if (scrollTop < expandThresholdTop) {
    return false;
  }
  const delta = scrollTop - lastScrollTop;
  if (delta > deadzoneDown) {
    return true;
  }
  if (delta < -deadzoneUp) {
    return false;
  }
  return isMinimized;
}

/**
 * Clamps a numeric value to [min, max].
 */
export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(max, Math.max(min, value));
}

/**
 * Converts instantaneous scroll delta (px per frame) into normalized clamped velocity
 * in [-1, 1] and computes gentle GPU-friendly tilt (deg) and parallax offset (px).
 */
export function computeScrollPhysics(deltaY: number, prevSmoothVelocity: number) {
  const rawVelocity = clamp(deltaY / 42, -1, 1);
  // Exponential smoothing toward target velocity
  const smoothVelocity = prevSmoothVelocity + (rawVelocity - prevSmoothVelocity) * 0.24;
  // Snap tiny residuals to zero so the rAF loop settles cleanly
  const settledVelocity = Math.abs(smoothVelocity) < 0.004 ? 0 : smoothVelocity;
  const tiltDeg = clamp(settledVelocity * 2.2, -2.2, 2.2);
  const parallaxPx = clamp(settledVelocity * -8, -8, 8);
  return {
    velocity: settledVelocity,
    tiltDeg,
    parallaxPx,
    isSettled: settledVelocity === 0 && Math.abs(deltaY) < 0.5,
  };
}

/**
 * Clamps pointer coordinates relative to an element's bounds into CSS percentage strings
 * for the radial specular press highlight (--tap-x, --tap-y).
 */
export function computeTapPercent(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { xPct: number; yPct: number } {
  const w = rect.width > 0 ? rect.width : 1;
  const h = rect.height > 0 ? rect.height : 1;
  const xPct = Math.round(clamp(((clientX - rect.left) / w) * 100, 0, 100) * 10) / 10;
  const yPct = Math.round(clamp(((clientY - rect.top) / h) * 100, 0, 100) * 10) / 10;
  return { xPct, yPct };
}

/**
 * Computes the horizontal translateX percentage for the sliding active glass lens
 * inside an equal-width tab bar.
 */
export function computeLensOffsetPercent(activeIndex: number, totalTabs: number): number {
  if (totalTabs <= 0 || activeIndex < 0) return 0;
  return clamp(activeIndex, 0, totalTabs - 1) * 100;
}
