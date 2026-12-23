import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Compass,
  Home,
  User,
} from 'lucide-react';
import type { MePayload } from '../types/api';
import { computeLensOffsetPercent, computeTabBarMinimized } from '../utils/liquidGlassMath';

export type NavTab = 'home' | 'explore' | 'practice' | 'mocks' | 'progress' | 'admin';

const NAV_ITEMS: Array<{ id: Exclude<NavTab, 'admin'>; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'practice', label: 'Practice', icon: BookOpen },
  { id: 'mocks', label: 'Mock Tests', icon: ClipboardCheck },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
];

interface TopNavAndTabBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  me: MePayload | null;
  onOpenProfile: () => void;
}

export function TopNavAndTabBar({ activeTab, onSelectTab, me, onOpenProfile }: TopNavAndTabBarProps) {
  const [minimized, setMinimized] = useState(false);
  const lastYRef = useRef(0);
  const minimizedRef = useRef(false);
  const tickingRef = useRef(false);

  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeTab),
  );
  const isNavTabActive = NAV_ITEMS.some((item) => item.id === activeTab);
  const ActiveMobileIcon = NAV_ITEMS[activeIndex]?.icon ?? Home;
  const activeMobileLabel = NAV_ITEMS[activeIndex]?.label ?? 'Home';
  const lensOffset = computeLensOffsetPercent(activeIndex, NAV_ITEMS.length);

  // Implements iOS 26 tabBarMinimizeBehavior (.onScrollDown) with 8px deadzone & stay expanded < 48px
  useEffect(() => {
    const onScroll = () => {
      if (tickingRef.current) return;
      tickingRef.current = true;
      window.requestAnimationFrame(() => {
        const y = window.scrollY || 0;
        const nextMinimized = computeTabBarMinimized({
          scrollTop: y,
          lastScrollTop: lastYRef.current,
          isMinimized: minimizedRef.current,
          deadzoneDown: 8,
          deadzoneUp: 6,
          expandThresholdTop: 48,
        });

        if (nextMinimized !== minimizedRef.current) {
          minimizedRef.current = nextMinimized;
          setMinimized(nextMinimized);
        }

        lastYRef.current = y;
        tickingRef.current = false;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSelect = (tab: NavTab) => {
    minimizedRef.current = false;
    setMinimized(false);
    onSelectTab(tab);
  };

  return (
    <>
      {/* Soft top scroll edge scrim with progressive blur beneath floating header */}
      <div
        aria-hidden="true"
        className="scroll-edge-top pointer-events-none fixed top-0 left-0 right-0 z-20 h-24"
      />

      {/* Top Navigation — strict 3-zone contract inside persistent Liquid Glass capsule */}
      <header className="sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2.5 sm:pt-3.5">
          <div className="liquid-glass h-12 md:h-14 px-3 sm:px-4 rounded-full flex items-center justify-between gap-6">
            {/* Zone 1: Single-line brand wordmark */}
            <button
              type="button"
              onClick={() => handleSelect('home')}
              className="glass-press text-[17px] font-bold tracking-[-0.015em] text-[#0F172A] dark:text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] rounded-full px-2.5 py-1.5"
            >
              Scholarly
            </button>

            {/* Zone 2: 5 concise single-line nav links with sliding Liquid Glass active lens */}
            <nav
              aria-label="Primary navigation"
              data-glass-group="desktop-nav"
              className="hidden md:grid grid-cols-5 relative items-center p-1 rounded-full liquid-glass-segment"
            >
              {isNavTabActive && (
                <span
                  aria-hidden="true"
                  className="glass-lens-slider pointer-events-none absolute top-1 bottom-1 left-1 rounded-full liquid-glass-active-lens"
                  style={{
                    width: `calc((100% - 0.5rem) / ${NAV_ITEMS.length})`,
                    transform: `translate3d(${lensOffset}%, 0, 0)`,
                  }}
                />
              )}
              {NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`glass-press relative z-10 h-9 px-4 rounded-full text-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] ${
                      isActive
                        ? 'text-[#0066CC] dark:text-[#64B5FF] font-semibold'
                        : 'text-[#475569] dark:text-[#CBD5E1] font-medium hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: 1 primary action / profile pill */}
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={onOpenProfile}
                aria-label={me ? `Open profile for ${me.user.name}` : 'Sign in or open settings'}
                className={`glass-press flex items-center gap-1.5 h-9 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] ${
                  me
                    ? 'liquid-glass-control text-[#0F172A] dark:text-white'
                    : 'liquid-glass-primary text-white'
                }`}
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span className="max-w-[100px] truncate">{me ? me.user.name.split(' ')[0] : 'Sign In'}</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Soft bottom scroll edge scrim behind the floating Liquid Glass tab bar (mobile) */}
      <div
        aria-hidden="true"
        className="md:hidden scroll-edge-bottom pointer-events-none fixed bottom-0 left-0 right-0 z-30 h-28"
      />

      {/* Mobile Floating Liquid Glass Tab Bar with 52px compact scroll-minimize & sliding glass lens */}
      <nav
        aria-label="Mobile navigation"
        data-minimized={minimized ? 'true' : 'false'}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 px-3 pointer-events-none flex justify-center"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        {minimized ? (
          <button
            type="button"
            onClick={() => {
              minimizedRef.current = false;
              setMinimized(false);
            }}
            aria-label={`Expand navigation bar (${activeMobileLabel} active)`}
            data-testid="mobile-tabbar-pill"
            className="pointer-events-auto glass-press tabbar-capsule-transition liquid-glass w-[52px] h-[52px] rounded-full flex items-center justify-center text-[#0066CC] dark:text-[#64B5FF] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]"
          >
            <ActiveMobileIcon className="w-[22px] h-[22px]" strokeWidth={2.35} />
          </button>
        ) : (
          <div
            data-glass-group="mobile-nav"
            className="pointer-events-auto tabbar-capsule-transition liquid-glass relative rounded-full grid grid-cols-5 items-center w-full max-w-[404px] p-1.5"
          >
            {/* Sliding active inner glass lens capsule */}
            {isNavTabActive && (
              <span
                aria-hidden="true"
                className="glass-lens-slider pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 rounded-full liquid-glass-active-lens"
                style={{
                  width: `calc((100% - 0.75rem) / ${NAV_ITEMS.length})`,
                  transform: `translate3d(${lensOffset}%, 0, 0)`,
                }}
              />
            )}

            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`glass-press relative z-10 flex flex-col items-center justify-center rounded-full cursor-pointer min-h-[46px] py-1.5 gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF] transition-colors ${
                    isActive
                      ? 'text-[#0066CC] dark:text-[#64B5FF]'
                      : 'text-[#475569] dark:text-[#CBD5E1]'
                  }`}
                >
                  <Icon className="w-[19px] h-[19px]" strokeWidth={isActive ? 2.35 : 1.85} />
                  <span className="text-[10px] font-medium tracking-tight leading-none whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </nav>
    </>
  );
}
