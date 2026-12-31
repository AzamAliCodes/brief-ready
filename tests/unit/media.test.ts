import { describe, expect, it } from "vitest";
import {
  formatFileSize,
  getMediaKind,
  MAX_TOTAL_MEDIA_BYTES,
  resolveMimeType,
  validateMediaFiles,
} from "@/lib/media";
import { AnalyseRequest } from "@/lib/schema";

describe("media attachments (images & documents)", () => {
  it("accepts images and documents while rejecting video/audio/executables", () => {
    expect(resolveMimeType({ name: "brief.pdf", type: "" })).toBe("application/pdf");
    expect(resolveMimeType({ name: "wireframe.JPG", type: "image/jpg" })).toBe("image/jpeg");
    expect(resolveMimeType({ name: "scope.md", type: "" })).toBe("text/markdown");
    expect(resolveMimeType({ name: "photo.heic", type: "" })).toBe("image/heic");
    expect(resolveMimeType({ name: "note.mp3", type: "audio/mpeg" })).toBeNull();
    expect(resolveMimeType({ name: "demo.mp4", type: "video/mp4" })).toBeNull();
    expect(resolveMimeType({ name: "malware.exe", type: "application/x-msdownload" })).toBeNull();

    expect(getMediaKind("application/pdf")).toBe("pdf");
    expect(getMediaKind("image/png")).toBe("image");
    expect(getMediaKind("text/plain")).toBe("text");
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe("1.5 MB");
  });

  it("enforces max 3 files, supported types, and 3 MB total size", () => {
    const ok = validateMediaFiles([], [
      { name: "scope.pdf", type: "application/pdf", size: 500_000 },
      { name: "shot.png", type: "image/png", size: 200_000 },
    ]);
    expect(ok.accepted).toHaveLength(2);
    expect(ok.error).toBeNull();

    const tooMany = validateMediaFiles(
      [{ sizeBytes: 100 }, { sizeBytes: 100 }, { sizeBytes: 100 }],
      [{ name: "extra.pdf", type: "application/pdf", size: 100 }]
    );
    expect(tooMany.accepted).toHaveLength(0);
    expect(tooMany.error).toMatch(/up to 3 files/i);

    const tooBig = validateMediaFiles([], [
      { name: "huge.pdf", type: "application/pdf", size: MAX_TOTAL_MEDIA_BYTES + 1 },
    ]);
    expect(tooBig.accepted).toHaveLength(0);
    expect(tooBig.error).toMatch(/under 3\.0 MB/i);

    const badType = validateMediaFiles([], [
      { name: "clip.mp4", type: "video/mp4", size: 500 },
    ]);
    expect(badType.accepted).toHaveLength(0);
    expect(badType.error).toMatch(/isn't supported/i);
  });

  it("allows AnalyseRequest with empty text when valid media attachments are present", () => {
    const textOnlyTooShort = AnalyseRequest.safeParse({ text: "hi" });
    expect(textOnlyTooShort.success).toBe(false);

    const withAttachment = AnalyseRequest.safeParse({
      text: "",
      attachments: [
        {
          name: "scope.pdf",
          mimeType: "application/pdf",
          sizeBytes: 12,
          dataBase64: btoa("hello world!"),
        },
      ],
    });
    expect(withAttachment.success).toBe(true);
  });
});
