"use client";

import { useEffect, useRef } from "react";

function formatDate(date: string, timeZone?: string): string {
  return new Date(date).toLocaleString("en-CA", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: timeZone,
  });
}

// Shows a date and time in the visitor's own time zone. The server doesn't know
// that time zone, so it shows UTC first. The browser then writes the local time.
export function LocalTime({ date }: { date: string }) {
  const timeElement = useRef<HTMLTimeElement>(null);

  useEffect(() => {
    if (timeElement.current) {
      timeElement.current.textContent = formatDate(date);
    }
  }, [date]);

  return (
    <time ref={timeElement} dateTime={date}>
      {formatDate(date, "UTC")}
    </time>
  );
}
