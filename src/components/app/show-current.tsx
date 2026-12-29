"use client";

import { useEffect, useRef } from "react";

/** Inside a row that scrolls sideways: brings the chosen one into sight (without moving the page). */
export function ShowCurrent() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const row = ref.current?.parentElement;
    const on = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  });
  return <span ref={ref} hidden />;
}
