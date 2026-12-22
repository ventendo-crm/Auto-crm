import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MediaType } from "@prisma/client";
import {
  detectMediaType,
  detectMediaTypeFromBuffer,
  getMaxSizeForType,
  guessMediaContentType,
  MAX_PDF_SIZE,
} from "@/lib/validators/media";

describe("deal gallery media types", () => {
  it("recognizes a PDF by mime, extension content type, and file signature", () => {
    assert.equal(detectMediaType("application/pdf"), MediaType.PDF);
    assert.equal(guessMediaContentType("invoice.PDF"), "application/pdf");
    assert.equal(
      detectMediaTypeFromBuffer(Buffer.from("%PDF-1.4\n%EOF\n")),
      MediaType.PDF,
    );
    assert.equal(getMaxSizeForType(MediaType.PDF), MAX_PDF_SIZE);
  });

  it("still recognizes photos and videos", () => {
    assert.equal(detectMediaType("image/jpeg"), MediaType.PHOTO);
    assert.equal(detectMediaType("video/mp4"), MediaType.VIDEO);
  });
});
