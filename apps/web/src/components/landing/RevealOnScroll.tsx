"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

interface RevealOnScrollProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}

export function RevealOnScroll({
  children,
  className = "",
  delayMs = 0,
}: RevealOnScrollProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSettled(true);
      return;
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setSettled(true);
      return;
    }

    const checkPosition = () => {
      const rect = node.getBoundingClientRect();
      if (rect.top <= window.innerHeight + 80) {
        setSettled(true);
        return true;
      }
      return false;
    };

    if (checkPosition()) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight + 80) {
            setSettled(true);
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.01, rootMargin: "0px 0px 80px 0px" },
    );

    observer.observe(node);

    const onScrollOrHash = () => {
      if (checkPosition()) {
        observer.unobserve(node);
      }
    };

    window.addEventListener("scroll", onScrollOrHash, { passive: true });
    window.addEventListener("hashchange", onScrollOrHash);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScrollOrHash);
      window.removeEventListener("hashchange", onScrollOrHash);
    };
  }, []);

  return (
    <div
      ref={ref}
      style={delayMs ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`opacity-100 transition-transform duration-300 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
        settled ? "translate-y-0" : "translate-y-2 motion-reduce:translate-y-0"
      } ${className}`}
    >
      {children}
    </div>
  );
}
