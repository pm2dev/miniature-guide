import { expect, it } from "vitest";
import { passwordProblem } from "./password";

it("accepts 8 characters up to bcrypt's 72 bytes", () => {
  expect(passwordProblem("a".repeat(7))).toMatch(/at least 8/);
  expect(passwordProblem("a".repeat(8))).toBeNull();
  expect(passwordProblem("a".repeat(72))).toBeNull();
  expect(passwordProblem("a".repeat(73))).toMatch(/too long/);
  expect(passwordProblem("é".repeat(40))).toMatch(/too long/);
});
