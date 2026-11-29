import { expect, it } from "vitest";
import { imageContentType, imagePixelSize } from "../apps/customer/lib/storage";

it("recognizes a PNG and rejects a text file", () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  expect(imageContentType(png)).toBe("image/png");
  expect(imageContentType(Buffer.from("not an image"))).toBeNull();
  expect(imagePixelSize(png)).toEqual({ width: 1, height: 1 });
});
