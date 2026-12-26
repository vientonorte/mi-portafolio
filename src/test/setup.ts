import '@testing-library/jest-dom';
import React from 'react';
import { beforeAll, beforeEach, vi } from 'vitest';
import { CONSENT_STORAGE_KEY, CONSENT_VERSION } from '@/lib/consent';
import { preloadAllTranslations } from '@/lib/i18n/loader';

beforeAll(async () => {
  await preloadAllTranslations();
});

/** Por defecto los tests asumen aceptación, como una persona que ya eligió. Los tests de consentimiento lo pisan. */
beforeEach(() => {
  try {
    localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ analytics: true, ads: true, ts: 1, version: CONSENT_VERSION })
    );
  } catch {
    /* jsdom sin storage */
  }
});

function createMotionComponent(tag: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Component = ({ children, initial, animate, exit, whileInView, whileHover, transition, viewport, ...rest }: any) => {
    void initial; void animate; void exit; void whileInView; void whileHover; void transition; void viewport;
    return React.createElement(tag, rest, children);
  };
  Component.displayName = `motion.${tag}`;
  return Component;
}

const mockMotionValue = { get: () => 0, set: vi.fn(), onChange: vi.fn() };

vi.mock('motion/react', () => ({
  motion: new Proxy({}, {
    get: (_target, prop) => createMotionComponent(String(prop)),
  }),
  useInView: () => true,
  useReducedMotion: () => false,
  useScroll: () => ({ scrollYProgress: mockMotionValue }),
  useSpring: () => mockMotionValue,
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
}));

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

class MockIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = "";
  readonly thresholds = [];
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  takeRecords = vi.fn().mockReturnValue([]);
}

class MockResizeObserver implements ResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

global.IntersectionObserver =
  MockIntersectionObserver as unknown as typeof IntersectionObserver;

global.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
