import { describe, expect, test } from "vitest";
import { colorName, freshHue } from "@/lib/hue";
import { newSubjectSchema } from "@/lib/schemas";

describe("freshHue", () => {
  test.each([
    [[], 247],
    [[0], 180],
    [[350, 10], 180],
    [[0, 90], 225],
    // Two subjects on one hue leave the same gap as one.
    [[40, 40, 100], 250],
    // Equal gaps: the first.
    [[0, 180], 90],
    [[0, 359], 180],
  ])("%j gives %i", (used, hue) => {
    expect(freshHue(used)).toBe(hue);
  });

  test("always answers a whole hue", () => {
    for (let a = 0; a < 360; a += 7) {
      for (let b = 0; b < 360; b += 11) {
        const hue = freshHue([a, b, 359]);
        expect(Number.isInteger(hue) && hue >= 0 && hue <= 359).toBe(true);
      }
    }
  });
});

test.each([
  [0, 50, "Pink"],
  [20, 50, "Coral"],
  [50, 50, "Orange"],
  [80, 50, "Yellow"],
  [110, 50, "Green"],
  [160, 50, "Teal"],
  [210, 45, "Blue"],
  [265, 44, "Pale purple"],
  [320, 10, "Pale pink"],
  [200, 9, "Grey"],
])("hue %i at strength %i is %s", (hue, strength, name) => {
  expect(colorName({ hue, strength })).toBe(name);
});

describe("the subject schema", () => {
  const parse = (color: unknown) => newSubjectSchema.safeParse({ name: "Made-up", color, icon: "atom", examOn: null });

  test("takes the edges of the palette", () => {
    expect(parse({ hue: 0, strength: 0 }).success).toBe(true);
    expect(parse({ hue: 359, strength: 100 }).success).toBe(true);
  });

  test.each([
    { hue: 360, strength: 50 },
    { hue: -1, strength: 50 },
    { hue: 1.5, strength: 50 },
    { hue: 1, strength: 101 },
    { hue: 1 },
    undefined,
  ])("refuses %j", (color) => {
    const result = parse(color);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({ message: "Pick a colour.", path: expect.arrayContaining(["color"]) });
  });
});
