import { expect, it } from "vitest";
import { formatCode, newSignupCode, normalizeCode } from "./signup-code";

it("makes different 8-character codes without look-alike characters", () => {
  const codes = Array.from({ length: 200 }, newSignupCode);
  expect(new Set(codes).size).toBe(200);
  for (const code of codes) expect(code).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);
});

it("reads a code back however it was typed", () => {
  const code = newSignupCode();
  expect(normalizeCode(formatCode(code))).toBe(code);
  expect(normalizeCode(` ${formatCode(code).toLowerCase()} `)).toBe(code);
});
