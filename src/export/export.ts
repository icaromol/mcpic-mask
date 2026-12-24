import { renderToCanvas } from "../browser/render";
import type { Operation } from "../core/cover/types";

export type ExportFormat = "png" | "jpeg" | "webp";

export interface FormatInfo {
  mime: string;
  extension: string;
  quality?: number;
}

export const EXPORT_FORMATS: Record<ExportFormat, FormatInfo> = {
  png: { mime: "image/png", extension: "png" },
  jpeg: { mime: "image/jpeg", extension: "jpg", quality: 0.92 },
  webp: { mime: "image/webp", extension: "webp", quality: 0.92 },
};

export function exportFileName(name: string, format: ExportFormat): string {
  const dot = name.lastIndexOf(".");
  const base = (dot > 0 ? name.slice(0, dot) : name).trim() || "image";
  return `${base}-redacted.${EXPORT_FORMATS[format].extension}`;
}

export type Encode = (type: string, quality?: number) => Promise<Blob>;

function canvasEncode(canvas: HTMLCanvasElement): Encode {
  return (type, quality) =>
    new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("The image could not be encoded"));
        },
        type,
        quality,
      );
    });
}

export async function encodeCanvas(
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  encode: Encode = canvasEncode(canvas),
): Promise<Blob> {
  const { mime, quality } = EXPORT_FORMATS[format];
  return encode(mime, quality);
}

export async function exportImage(
  bitmap: ImageBitmap,
  name: string,
  operations: Operation[],
  format: ExportFormat,
): Promise<{ blob: Blob; fileName: string }> {
  const canvas = document.createElement("canvas");
  renderToCanvas(canvas, bitmap, operations);
  const encoded = await encodeCanvas(canvas, format);
  const blob = await stripMetadata(encoded, format);
  return { blob, fileName: exportFileName(name, format) };
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const JPEG_METADATA_MARKER = (marker: number) =>
  (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
const WEBP_METADATA_CHUNKS = new Set(["EXIF", "XMP ", "ICCP"]);
const WEBP_VP8X_METADATA_FLAGS = 0x20 | 0x08 | 0x04;

function concatBytes(
  parts: Uint8Array<ArrayBufferLike>[],
): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.slice(offset, offset + length));
}

function stripJpegMetadata(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array<ArrayBufferLike>[] = [bytes.subarray(0, 2)];
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      parts.push(bytes.subarray(offset));
      break;
    }
    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xda || marker === 0xd9) {
      parts.push(bytes.subarray(offset));
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(bytes.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }
    const length = ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
    const end = offset + 2 + length;
    if (!JPEG_METADATA_MARKER(marker)) parts.push(bytes.subarray(offset, end));
    offset = end;
  }
  return concatBytes(parts);
}

function stripWebpMetadata(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array<ArrayBufferLike>[] = [];
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = ascii(bytes, offset, 4);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const length = view.getUint32(offset + 4, true);
    const end = offset + 8 + length + (length % 2);
    if (!WEBP_METADATA_CHUNKS.has(type)) {
      const chunk = bytes.slice(offset, end);
      if (type === "VP8X")
        chunk[8] = (chunk[8] ?? 0) & ~WEBP_VP8X_METADATA_FLAGS;
      parts.push(chunk);
    }
    offset = end;
  }
  const body = concatBytes(parts);
  const size = 4 + body.length;
  const header = new Uint8Array(12);
  header.set([0x52, 0x49, 0x46, 0x46]);
  header.set(
    [size & 0xff, (size >>> 8) & 0xff, (size >>> 16) & 0xff, size >>> 24],
    4,
  );
  header.set([0x57, 0x45, 0x42, 0x50], 8);
  return concatBytes([header, body]);
}

export async function stripMetadata(
  blob: Blob,
  format: ExportFormat,
): Promise<Blob> {
  if (format === "png") return blob;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const stripped =
    format === "jpeg" ? stripJpegMetadata(bytes) : stripWebpMetadata(bytes);
  return new Blob([stripped], { type: blob.type });
}
