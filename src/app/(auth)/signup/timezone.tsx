"use client";

/** Hidden field carrying the browser's timezone, so "today" is right for the user. */
export function TimezoneField() {
  return (
    <input
      type="hidden"
      name="timezone"
      ref={(el) => {
        if (el) el.value = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
      }}
    />
  );
}
