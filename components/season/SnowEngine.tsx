/**
 * Seasonal snowfall.
 *
 * Level 1 renders two tiled CSS layers. Level 3 swaps in a canvas where flakes
 * ride the wind and settle on UI surfaces ([data-snowcap], plus header, aside,
 * sections and buttons), melting back over time. Reduced motion keeps the
 * static layers and never starts the loop.
 */

import React, { useEffect, useRef } from 'react';
import { ChristmasLevel, prefersReducedMotion } from '../../utils/christmas';

interface Flake {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  drift: number;
  rot: number;
  spin: number;
  bucket: number;
}

interface Surface {
  el: Element;
  rect: DOMRect;
  cap: number;
}

const SURFACE_SELECTOR = '[data-snowcap], header, aside, main section, button';
const SURFACE_LIMIT = 70;
const MIN_WIDTH = 48;
const MIN_HEIGHT = 24;

const SnowEngine: React.FC<{ level: ChristmasLevel }> = ({ level }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasActive = level === 3 && !prefersReducedMotion();

  useEffect(() => {
    if (!canvasActive) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const caps = new Map<Element, number>();
    let surfaces: Surface[] = [];
    let flakes: Flake[] = [];
    let width = window.innerWidth;
    let height = window.innerHeight;
    let lastCollect = 0;
    let lastTime = performance.now();
    let meltUntil = 0;
    let pointerX = -999;
    let pointerY = -999;
    let raf = 0;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    function spawn(): Flake {
      const depth = Math.random();
      return {
        x: Math.random() * width,
        y: -Math.random() * height,
        r: 1.8 + depth * 3.2,
        vx: 0,
        vy: 10 + depth * 24,
        phase: Math.random() * Math.PI * 2,
        drift: 5 + Math.random() * 12,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.2,
        bucket: 0,
      };
    }

    // A six-arm crystal: distant flakes stay soft dots, close ones get full
    // arms with branch stubs so the shape reads as a snowflake. Flakes are
    // grouped into fixed depth buckets so a frame costs eight draw calls
    // instead of one per flake, with no per-frame allocations.
    const TWO_PI = Math.PI * 2;
    const BUCKETS = [
      { alpha: 0.5, width: 0, fill: true },
      { alpha: 0.55, width: 0, fill: true },
      { alpha: 0.6, width: 0.75, fill: false },
      { alpha: 0.7, width: 0.75, fill: false },
      { alpha: 0.8, width: 0.75, fill: false },
      { alpha: 0.6, width: 1, fill: false },
      { alpha: 0.7, width: 1, fill: false },
      { alpha: 0.8, width: 1, fill: false },
    ];

    const bucketFor = (flake: Flake): number => {
      if (flake.r < 2.4) return 0.4 + flake.r * 0.06 < 0.53 ? 0 : 1;
      const alpha = 0.35 + flake.r * 0.09;
      const base = alpha <= 0.62 ? 2 : alpha <= 0.72 ? 3 : 4;
      return base + (flake.r > 3.8 ? 3 : 0);
    };

    const traceCrystal = (flake: Flake) => {
      const { x, y, r } = flake;
      for (let arm = 0; arm < 6; arm += 1) {
        const angle = flake.rot + (arm * Math.PI) / 3;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx * r, y + dy * r);
        const bx = x + dx * r * 0.58;
        const by = y + dy * r * 0.58;
        ctx.moveTo(bx, by);
        ctx.lineTo(
          bx + Math.cos(angle + 0.62) * r * 0.24,
          by + Math.sin(angle + 0.62) * r * 0.24
        );
        ctx.moveTo(bx, by);
        ctx.lineTo(
          bx + Math.cos(angle - 0.62) * r * 0.24,
          by + Math.sin(angle - 0.62) * r * 0.24
        );
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(130, Math.max(45, width / 8)));
      // Seed across the whole viewport so the snowfall reads immediately
      // instead of trickling in from the top after several seconds.
      flakes = Array.from({ length: count }, () => {
        const flake = spawn();
        flake.y = Math.random() * height;
        return flake;
      });
      lastCollect = 0;
    };

    const refreshSurfaces = (now: number) => {
      if (now - lastCollect < 300) return;
      lastCollect = now;
      surfaces = [];
      for (const el of document.querySelectorAll(SURFACE_SELECTOR)) {
        if (surfaces.length >= SURFACE_LIMIT) break;
        if (el.closest('.season-snow-canvas, .season-snow-css, .season-frost')) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < MIN_WIDTH || rect.height < MIN_HEIGHT) continue;
        if (rect.bottom < 0 || rect.top > height) continue;
        surfaces.push({ el, rect, cap: caps.get(el) ?? 0 });
      }
    };

    const tick = (time: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (time - lastTime) / 1000));
      lastTime = time;
      ctx.clearRect(0, 0, width, height);
      refreshSurfaces(time);

      const melting = time < meltUntil;
      const dark = document.documentElement.classList.contains('dark');
      const flakeColor = dark ? 'rgba(240, 248, 255, 0.95)' : 'rgba(96, 132, 171, 0.9)';

      for (const surface of surfaces) {
        surface.cap = Math.max(0, surface.cap - (melting ? 0.9 : 0.006) * dt);
        caps.set(surface.el, surface.cap);
      }

      for (const flake of flakes) {
        flake.phase += dt * 0.9;
        flake.rot += flake.spin * dt;
        flake.x += (flake.vx + Math.sin(flake.phase) * flake.drift) * dt;
        flake.y += flake.vy * dt;
        flake.vx *= 0.985;

        const dx = flake.x - pointerX;
        const dy = flake.y - pointerY;
        if (dx * dx + dy * dy < 2600) flake.vx += (dx >= 0 ? 1 : -1) * 60 * dt;

        let settled = false;
        if (!melting && flake.y > 0) {
          for (const surface of surfaces) {
            const { rect } = surface;
            if (
              flake.x >= rect.left &&
              flake.x <= rect.right &&
              flake.y >= rect.top - 3 &&
              flake.y <= rect.top + 3
            ) {
              if (Math.random() < 0.4) {
                surface.cap = Math.min(1, surface.cap + 0.1);
                caps.set(surface.el, surface.cap);
              }
              settled = true;
              break;
            }
          }
        }

        if (settled || flake.y > height + 10 || flake.x < -30 || flake.x > width + 30) {
          Object.assign(flake, spawn());
          flake.y = -4;
        }

        flake.bucket = bucketFor(flake);
      }

      ctx.fillStyle = flakeColor;
      ctx.strokeStyle = flakeColor;
      ctx.lineCap = 'round';
      for (let i = 0; i < BUCKETS.length; i += 1) {
        const spec = BUCKETS[i];
        let any = false;
        ctx.globalAlpha = spec.alpha;
        if (spec.fill) {
          ctx.beginPath();
          for (const flake of flakes) {
            if (flake.bucket !== i) continue;
            any = true;
            ctx.moveTo(flake.x + flake.r, flake.y);
            ctx.arc(flake.x, flake.y, flake.r, 0, TWO_PI);
          }
          if (any) ctx.fill();
        } else {
          ctx.lineWidth = spec.width;
          ctx.beginPath();
          for (const flake of flakes) {
            if (flake.bucket !== i) continue;
            any = true;
            traceCrystal(flake);
          }
          if (any) ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      for (const surface of surfaces) {
        if (surface.cap <= 0.02) continue;
        const { rect } = surface;
        const capHeight = 0.8 + surface.cap * 2.2;
        const gradient = ctx.createLinearGradient(0, rect.top - capHeight, 0, rect.top + 2);
        gradient.addColorStop(
          0,
          dark
            ? `rgba(219, 240, 255, ${0.3 + surface.cap * 0.4})`
            : `rgba(255, 255, 255, ${0.45 + surface.cap * 0.4})`
        );
        gradient.addColorStop(1, dark ? 'rgba(120, 170, 205, 0.12)' : 'rgba(186, 216, 240, 0.22)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(
          rect.left + 3,
          rect.top - capHeight + 1,
          Math.max(2, rect.width - 6),
          capHeight,
          capHeight / 2
        );
        ctx.fill();
      }

      raf = requestAnimationFrame(tick);
    };

    const onScroll = () => {
      lastCollect = 0;
    };
    const onMove = (event: MouseEvent) => {
      pointerX = event.clientX;
      pointerY = event.clientY;
    };
    const onThaw = () => {
      meltUntil = performance.now() + 2200;
    };
    const onVisibility = () => {
      lastTime = performance.now();
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('zentask:thaw', onThaw);
    document.addEventListener('visibilitychange', onVisibility);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('zentask:thaw', onThaw);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [canvasActive]);

  if (canvasActive) {
    return <canvas ref={canvasRef} className="season-snow-canvas" aria-hidden="true" />;
  }
  return (
    <div className="season-snow-css" aria-hidden="true">
      <span />
      <span />
    </div>
  );
};

export default SnowEngine;
