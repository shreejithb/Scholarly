import { useEffect } from 'react';
import { computeScrollPhysics, computeTapPercent } from './liquidGlassMath';

const PRESS_SELECTOR = '.glass-press, .ios-tap, .ios-card-interactive';
const GROUP_SELECTOR = '[data-glass-group]';

/**
 * Global delegated pointer interaction for iOS 26 Liquid Glass:
 * - Captures pointer coordinates into --tap-x / --tap-y for radial specular glow pulse
 * - Applies active press compression + blur boost via data-glass-pressing="true"
 * - Temporarily softens unfocused sibling options inside the same [data-glass-group]
 *   with data-glass-dim="true" (blur 1.5px, opacity 0.86), clearing cleanly within 220ms
 * - On release, triggers the 420ms spring-jump overshoot via data-glass-spring="true"
 */
export function useLiquidGlassInteractions(scrollContainerRef?: { current: HTMLElement | null }) {
  useEffect(() => {
    const prefersReducedMotion = () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let activeEl: HTMLElement | null = null;
    let activeGroup: HTMLElement | null = null;
    let dimClearTimer: number | null = null;
    const springTimers = new WeakMap<HTMLElement, number>();

    const clearGroupDim = (group: HTMLElement | null, immediate = false) => {
      if (!group) return;
      if (dimClearTimer !== null) {
        window.clearTimeout(dimClearTimer);
        dimClearTimer = null;
      }
      const run = () => {
        const dimmed = group.querySelectorAll<HTMLElement>('[data-glass-dim="true"]');
        dimmed.forEach((node) => {
          node.removeAttribute('data-glass-dim');
        });
      };
      if (immediate) {
        run();
      } else {
        dimClearTimer = window.setTimeout(run, 180);
      }
    };

    const releaseActive = (triggerSpring: boolean) => {
      const el = activeEl;
      const group = activeGroup;
      activeEl = null;
      activeGroup = null;

      if (el) {
        el.removeAttribute('data-glass-pressing');
        if (triggerSpring && !prefersReducedMotion()) {
          const prev = springTimers.get(el);
          if (prev) window.clearTimeout(prev);
          el.removeAttribute('data-glass-spring');
          // Force style reflow once only on pointerup so rapid taps re-trigger the jump
          void el.offsetWidth;
          el.setAttribute('data-glass-spring', 'true');
          const id = window.setTimeout(() => {
            el.removeAttribute('data-glass-spring');
          }, 440);
          springTimers.set(el, id);
        }
      }
      clearGroupDim(group, false);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button > 0) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const el = target.closest<HTMLElement>(PRESS_SELECTOR);
      if (!el || el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') {
        return;
      }

      if (activeEl && activeEl !== el) {
        releaseActive(false);
      }

      const rect = el.getBoundingClientRect();
      const { xPct, yPct } = computeTapPercent(event.clientX, event.clientY, rect);
      el.style.setProperty('--tap-x', `${xPct}%`);
      el.style.setProperty('--tap-y', `${yPct}%`);
      el.removeAttribute('data-glass-spring');
      el.setAttribute('data-glass-pressing', 'true');
      activeEl = el;

      // Soften unfocused sibling options inside the same explicit or natural group
      const group = el.closest<HTMLElement>(GROUP_SELECTOR);
      if (group) {
        if (dimClearTimer !== null) {
          window.clearTimeout(dimClearTimer);
          dimClearTimer = null;
        }
        activeGroup = group;
        const members = group.querySelectorAll<HTMLElement>(PRESS_SELECTOR);
        if (members.length > 1) {
          members.forEach((member) => {
            if (member !== el && !member.contains(el) && !el.contains(member)) {
              member.setAttribute('data-glass-dim', 'true');
            } else {
              member.removeAttribute('data-glass-dim');
            }
          });
        }
      }
    };

    const onPointerUp = () => releaseActive(true);
    const onPointerCancel = () => releaseActive(false);

    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerCancel, { passive: true });

    // Single rAF scroll-physics loop driving CSS custom properties only (zero layout thrash)
    const root = document.documentElement;
    const scroller = scrollContainerRef?.current ?? null;
    const getScrollY = () => (scroller ? scroller.scrollTop : window.scrollY || 0);

    let lastY = getScrollY();
    let smoothVelocity = 0;
    let rafId: number | null = null;
    let idleFrames = 0;

    const tick = () => {
      const y = getScrollY();
      const deltaY = y - lastY;
      lastY = y;

      const edgeProgress = Math.min(1, Math.max(0, y / 40));
      root.style.setProperty('--scroll-edge-top', edgeProgress.toFixed(3));

      if (prefersReducedMotion()) {
        root.style.setProperty('--scroll-vel', '0');
        root.style.setProperty('--scroll-tilt', '0deg');
        root.style.setProperty('--scroll-parallax', '0px');
        rafId = null;
        return;
      }

      const physics = computeScrollPhysics(deltaY, smoothVelocity);
      smoothVelocity = physics.velocity;

      root.style.setProperty('--scroll-vel', physics.velocity.toFixed(4));
      root.style.setProperty('--scroll-tilt', `${physics.tiltDeg.toFixed(3)}deg`);
      root.style.setProperty('--scroll-parallax', `${physics.parallaxPx.toFixed(2)}px`);

      if (physics.isSettled) {
        idleFrames += 1;
        if (idleFrames > 6) {
          root.style.setProperty('--scroll-vel', '0');
          root.style.setProperty('--scroll-tilt', '0deg');
          root.style.setProperty('--scroll-parallax', '0px');
          rafId = null;
          return;
        }
      } else {
        idleFrames = 0;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const scheduleScroll = () => {
      if (rafId === null) {
        idleFrames = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const targetEl: EventTarget = scroller ?? window;
    targetEl.addEventListener('scroll', scheduleScroll, { passive: true });
    // Initialize edge state once
    root.style.setProperty('--scroll-edge-top', Math.min(1, Math.max(0, lastY / 40)).toFixed(3));

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      targetEl.removeEventListener('scroll', scheduleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (dimClearTimer !== null) window.clearTimeout(dimClearTimer);
      clearGroupDim(activeGroup, true);
    };
  }, [scrollContainerRef]);
}
