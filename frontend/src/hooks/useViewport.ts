import { useEffect, useState } from "react";

export interface ViewportInfo {
  width: number;
  isMobile: boolean; // < 720px: phone / narrow COSMIC tile mode
  isWide: boolean; // >= 1220px: full desktop multi-pane layout
}

function readWidth(): number {
  if (typeof window === "undefined") return 1280;
  return window.innerWidth || 1280;
}

export function useViewport(): ViewportInfo {
  const [width, setWidth] = useState<number>(readWidth);

  useEffect(() => {
    const onResize = () => setWidth(readWidth());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return {
    width,
    isMobile: width < 720,
    isWide: width >= 1220,
  };
}
