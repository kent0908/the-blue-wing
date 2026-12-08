"use client";

import { useLayoutEffect, useState, type CSSProperties, type RefObject } from "react";

/** Position a compact list relative to the textarea's wrapper at the typed marker. */
export function useMentionPosition(input: RefObject<HTMLTextAreaElement | null>, start: number | undefined, value: string) {
  const [position, setPosition] = useState<CSSProperties>({});
  useLayoutEffect(() => {
    const area = input.current;
    if (!area || start === undefined) return;
    const markerIndex = start;
    function measure() {
      if (!area) return;
      const style = getComputedStyle(area);
      const mirror = document.createElement("div");
      Object.assign(mirror.style, {
        position: "fixed", top: "0", left: "0", visibility: "hidden", pointerEvents: "none",
        boxSizing: "border-box", width: area.clientWidth + "px", whiteSpace: "pre-wrap", overflowWrap: "break-word",
        font: style.font, lineHeight: style.lineHeight, letterSpacing: style.letterSpacing, padding: style.padding,
        textAlign: style.textAlign, direction: style.direction, tabSize: style.tabSize,
      });
      mirror.append(document.createTextNode(value.slice(0, markerIndex)));
      const marker = document.createElement("span");
      marker.textContent = value.slice(markerIndex, markerIndex + 1) || "@";
      mirror.append(marker, document.createTextNode(value.slice(markerIndex + 1)));
      document.body.append(mirror);
      const box = marker.getBoundingClientRect();
      mirror.remove();
      const line = parseFloat(style.lineHeight) || box.height;
      const x = Math.max(0, Math.min(box.left - area.scrollLeft, area.clientWidth - 280));
      const y = Math.max(0, Math.min(box.top - area.scrollTop, area.clientHeight - line));
      const view = window.visualViewport;
      const bottom = view ? view.offsetTop + view.height : innerHeight;
      const screenY = area.getBoundingClientRect().top + y;
      const above = bottom - screenY < 190 && screenY - (view?.offsetTop ?? 0) > bottom - screenY;
      setPosition({ left: area.offsetLeft + x, top: area.offsetTop + y + (above ? -5 : line + 5),
        transform: above ? "translateY(-100%)" : undefined,
        maxHeight: Math.max(50, Math.min(260, above ? screenY - (view?.offsetTop ?? 0) - 10 : bottom - screenY - line - 10)) });
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    area.addEventListener("scroll", measure);
    window.addEventListener("scroll", measure, true);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      area.removeEventListener("scroll", measure);
      window.removeEventListener("scroll", measure, true);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [input, start, value]);
  return position;
}
