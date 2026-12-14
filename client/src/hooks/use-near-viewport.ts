import { useEffect, useRef, useState } from "react";

const listeners = new Map<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | undefined;

export function useNearViewport() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === "undefined");

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    observer ??= new IntersectionObserver((entries) => {
      entries.forEach((entry) => listeners.get(entry.target)?.(entry.isIntersecting));
    }, { rootMargin: "200px" });
    listeners.set(element, setVisible);
    observer.observe(element);
    return () => {
      listeners.delete(element);
      observer?.unobserve(element);
    };
  }, []);

  return { ref, visible };
}