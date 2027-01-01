import { expect, test } from "vitest";
import { nearest, pose, thrown } from "@/lib/shelf";

test("the one in the middle faces you, and its neighbours turn towards it", () => {
  expect(pose(0, 156)).toEqual({ x: 0, turn: 0, scale: 1.14, layer: 200 });
  expect(pose(1, 156)).toMatchObject({ x: 10, turn: -34, scale: expect.closeTo(1), layer: 190 });
  expect(pose(-1, 156)).toMatchObject({ x: -10, turn: 34, scale: expect.closeTo(1), layer: 190 });
});

test("the further ones stand closer together, and turn no more", () => {
  // Each after the first moves in by three tenths of a slot.
  expect(pose(3, 100)).toEqual({ x: -50, turn: -34, scale: expect.closeTo(1), layer: 170 });
  expect(pose(-3, 100)).toEqual({ x: 50, turn: 34, scale: expect.closeTo(1), layer: 170 });
});

test("finds the one in the middle, past either end too", () => {
  expect(nearest(0, 156, 12)).toBe(0);
  expect(nearest(156 * 4 + 70, 156, 12)).toBe(4);
  expect(nearest(156 * 4 + 90, 156, 12)).toBe(5);
  expect(nearest(-80, 156, 12)).toBe(0);
  expect(nearest(99_999, 156, 12)).toBe(11);
  // Before it has been laid out.
  expect(nearest(0, 0, 12)).toBe(0);
});

test("a faster throw lands further", () => {
  // Left is forward, so a drag to the left has a speed below nothing.
  expect(thrown(156 * 3, 0, 156, 12)).toBe(3);
  expect(thrown(156 * 3, -1, 156, 12)).toBe(4);
  expect(thrown(156 * 3, -3, 156, 12)).toBe(6);
  expect(thrown(156 * 3, 9, 156, 12)).toBe(0);
});
