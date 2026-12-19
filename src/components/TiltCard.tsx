import React, { useEffect, useRef } from 'react';

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  onClick?: (e: React.MouseEvent<HTMLElement>) => void;
  /** Index used for smooth staggered entrance delay */
  index?: number;
  /** Max tilt angle in degrees (default 5.5) */
  maxTilt?: number;
  /** Semantic element tag */
  as?: 'article' | 'div';
}

function canUseTilt(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.dataset.batterySaver === 'true') return false;
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  } catch {
    return false;
  }
}

export default function TiltCard({
  children,
  className = '',
  style,
  onClick,
  index = 0,
  maxTilt = 5.5,
  as = 'article',
}: TiltCardProps) {
  const ref = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number>(0);

  // Smooth scroll-triggered entrance animation (fires once when card enters viewport)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reduced =
      document.documentElement.dataset.batterySaver === 'true' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reduced || typeof IntersectionObserver === 'undefined') {
      el.classList.add('card-revealed');
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            el.classList.add('card-revealed');
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.01, rootMargin: '80px 40px 80px 40px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || !canUseTilt()) return;
    const el = ref.current;
    if (!el) return;

    const clientX = e.clientX;
    const clientY = e.clientY;

    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = window.requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const x = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const y = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));

      const rotateY = (x - 0.5) * 2 * maxTilt;
      const rotateX = (0.5 - y) * 2 * maxTilt;

      el.style.setProperty('--tilt-rx', `${rotateX.toFixed(2)}deg`);
      el.style.setProperty('--tilt-ry', `${rotateY.toFixed(2)}deg`);
      el.style.setProperty('--glare-x', `${(x * 100).toFixed(1)}%`);
      el.style.setProperty('--glare-y', `${(y * 100).toFixed(1)}%`);
      el.style.setProperty('--glare-o', '1');
      el.dataset.tilting = 'true';
    });
  };

  const handlePointerLeave = () => {
    const el = ref.current;
    if (!el) return;
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    el.style.setProperty('--tilt-rx', '0deg');
    el.style.setProperty('--tilt-ry', '0deg');
    el.style.setProperty('--glare-o', '0');
    delete el.dataset.tilting;
  };

  const staggerDelay = `${Math.min(index % 12, 8) * 42}ms`;
  const mergedStyle: React.CSSProperties = {
    '--card-enter-delay': staggerDelay,
    ...style,
  } as React.CSSProperties;

  const combinedClass = `tilt-card ${className}`.trim();

  if (as === 'div') {
    return (
      <div
        ref={(node) => {
          ref.current = node;
        }}
        onClick={onClick}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={mergedStyle}
        className={combinedClass}
      >
        {children}
      </div>
    );
  }

  return (
    <article
      ref={(node) => {
        ref.current = node;
      }}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={mergedStyle}
      className={combinedClass}
    >
      {children}
    </article>
  );
}
