import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  computeLensOffsetPercent,
  computeScrollPhysics,
  computeTabBarMinimized,
  computeTapPercent,
} from './liquidGlassMath';

test('tab bar stays expanded when scrollTop < 48', () => {
  assert.equal(
    computeTabBarMinimized({ scrollTop: 32, lastScrollTop: 10, isMinimized: false }),
    false,
  );
  assert.equal(
    computeTabBarMinimized({ scrollTop: 47, lastScrollTop: 120, isMinimized: true }),
    false,
  );
});

test('tab bar minimizes only past 8px downward deadzone', () => {
  assert.equal(
    computeTabBarMinimized({ scrollTop: 80, lastScrollTop: 74, isMinimized: false }),
    false,
  );
  assert.equal(
    computeTabBarMinimized({ scrollTop: 85, lastScrollTop: 74, isMinimized: false }),
    true,
  );
});

test('tab bar expands on upward scroll past deadzone', () => {
  assert.equal(
    computeTabBarMinimized({ scrollTop: 140, lastScrollTop: 143, isMinimized: true }),
    true,
  );
  assert.equal(
    computeTabBarMinimized({ scrollTop: 130, lastScrollTop: 142, isMinimized: true }),
    false,
  );
});

test('scroll physics clamps tilt and parallax and settles to zero', () => {
  const fast = computeScrollPhysics(500, 0);
  assert.ok(Math.abs(fast.tiltDeg) <= 2.2);
  assert.ok(Math.abs(fast.parallaxPx) <= 8);
  assert.equal(fast.isSettled, false);

  let v = 0.01;
  for (let i = 0; i < 10; i++) {
    const step = computeScrollPhysics(0, v);
    v = step.velocity;
  }
  const done = computeScrollPhysics(0, v);
  assert.equal(done.velocity, 0);
  assert.equal(done.isSettled, true);
});

test('tap percentage clamps inside [0, 100]', () => {
  assert.deepEqual(
    computeTapPercent(150, 75, { left: 100, top: 50, width: 100, height: 100 }),
    { xPct: 50, yPct: 25 },
  );
  assert.deepEqual(
    computeTapPercent(10, 400, { left: 100, top: 50, width: 100, height: 100 }),
    { xPct: 0, yPct: 100 },
  );
});

test('clamp handles NaN safely and lens offset scales by index', () => {
  assert.equal(clamp(Number.NaN, -1, 1), 0);
  assert.equal(computeLensOffsetPercent(0, 5), 0);
  assert.equal(computeLensOffsetPercent(2, 5), 200);
  assert.equal(computeLensOffsetPercent(9, 5), 400);
});
