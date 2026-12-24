import { readFile, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { canvasTextRenderer } from "../core/cover/canvas-text.ts";
import { coverPixels } from "../core/cover/cover.ts";
import type { Cover, CoverType } from "../core/cover/types.ts";
import { type Term, TOGGLES, type Toggle } from "../core/detect/categories.ts";
import type { Found } from "../core/detect/find.ts";
import { checkTerm } from "../core/detect/terms.ts";
import { findSecrets } from "../core/find-secrets.ts";
import { closeOcr } from "../core/ocr/engine.ts";
import type { ToolDefinition, ToolResult } from "./tool.ts";

// The language data ships in the package, so OCR never touches the network.
const LANG_PATH = fileURLToPath(new URL("../ocr/models", import.meta.url));
// The same limit the app puts on a loaded image.
const MAX_INPUT_BYTES = 50 * 1024 * 1024;

const INPUT_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".bmp",
  ".avif",
];
const OUTPUT_FORMATS: Record<string, "png" | "jpeg" | "webp"> = {
  ".png": "png",
  ".jpg": "jpeg",
  ".jpeg": "jpeg",
  ".webp": "webp",
};
const QUALITY = 92;
const COVERS: CoverType[] = [
  "solid",
  "label",
  "hatch",
  "replace",
  "pixelate",
  "blur",
];

// An error whose message is the reply to the model.
class BadRequest extends Error {}

function fail(message: string): ToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

function reply(value: unknown): ToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
  };
}

function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

function alreadyExists(target: string): string {
  return `"${target}" already exists. Pass overwrite: true or choose another output_path.`;
}

function stringList(value: unknown, name: string): string[] {
  if (value === undefined) return [];
  if (
    !Array.isArray(value) ||
    !value.every((item) => typeof item === "string")
  ) {
    throw new BadRequest(`\`${name}\` must be an array of strings.`);
  }
  return value;
}

function parseCategories(value: unknown): readonly Toggle[] {
  if (value === undefined) return TOGGLES;
  const names = stringList(value, "categories");
  const unknown = names.find((name) => !TOGGLES.includes(name as Toggle));
  if (unknown !== undefined) {
    throw new BadRequest(
      `Unknown category "${unknown}". Accepted: ${TOGGLES.join(", ")}.`,
    );
  }
  return names as Toggle[];
}

// A term that cannot run is refused: skipping it would leave that text uncovered.
function parseTerms(args: Record<string, unknown>): Term[] {
  const terms: Term[] = [];
  const given: Term[] = [
    ...stringList(args.terms, "terms").map(
      (value): Term => ({ mode: "text", value }),
    ),
    ...stringList(args.patterns, "patterns").map(
      (value): Term => ({ mode: "regex", value }),
    ),
  ];
  for (const term of given) {
    const problem = checkTerm(term, terms);
    if (problem === "duplicate") continue;
    if (problem) {
      // The value is left out: it may be the secret itself.
      throw new BadRequest(
        `A ${term.mode === "regex" ? "pattern" : "term"} cannot be used (${problem}).`,
      );
    }
    terms.push(term);
  }
  return terms;
}

function parseCover(args: Record<string, unknown>): Cover {
  const type = args.cover ?? "solid";
  if (!COVERS.includes(type as CoverType)) {
    throw new BadRequest(`\`cover\` must be one of ${COVERS.join(", ")}.`);
  }
  if (type === "pixelate" || type === "blur") {
    const strength = args.strength ?? 40;
    if (typeof strength !== "number" || strength < 5 || strength > 100) {
      throw new BadRequest("`strength` must be a number from 5 to 100.");
    }
    return { type, strength };
  }
  const color = args.color ?? "#000000";
  if (typeof color !== "string" || !/^#([0-9a-f]{3}){1,2}$/i.test(color)) {
    throw new BadRequest("`color` must be a hex colour such as #000000.");
  }
  if (type === "label" || type === "replace") {
    const text = args.text ?? (type === "label" ? "REDACTED" : "••••••••");
    if (typeof text !== "string") {
      throw new BadRequest("`text` must be a string.");
    }
    return { type, color, text };
  }
  return { type: type as "solid" | "hatch", color };
}

function parseTarget(path: string, output: unknown): string {
  if (output === undefined) {
    const extension = extname(path);
    const kept = extension.toLowerCase() in OUTPUT_FORMATS ? extension : ".png";
    return join(dirname(path), `${basename(path, extension)}-redacted${kept}`);
  }
  if (typeof output !== "string" || !isAbsolute(output)) {
    throw new BadRequest("`output_path` must be an absolute path.");
  }
  if (!(extname(output).toLowerCase() in OUTPUT_FORMATS)) {
    throw new BadRequest(
      `The output file must end in ${Object.keys(OUTPUT_FORMATS).join(", ")}, got "${output}".`,
    );
  }
  return output;
}

// OCR reads a screenshot's JPEG better from the file than from pixels decoded here. With EXIF
// the file may be rotated, so then it reads the decoded pixels, which are upright.
function readsAsStored(bytes: Buffer): boolean {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && !bytes.includes("Exif\0\0");
}

// Calls share one OCR worker; the last one out frees it, so the process can exit.
let running = 0;

async function detectAndCover(
  bytes: Buffer,
  target: string,
  options: { enabled: readonly Toggle[]; terms: Term[]; cover: Cover },
): Promise<{ output: Uint8Array | null; found: Found[] }> {
  // Decoding applies the EXIF orientation: boxes are in the coordinates of what gets written.
  const image = await loadImage(bytes);
  const { width, height } = image;
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0);

  let found: Found[];
  running += 1;
  try {
    found = await findSecrets(
      readsAsStored(bytes) ? bytes : await canvas.encode("png"),
      { width, height },
      {
        assets: { langPath: LANG_PATH },
        languages: ["eng", "por"],
        enabled: options.enabled,
        terms: options.terms,
      },
    );
  } finally {
    running -= 1;
    if (running === 0) await closeOcr();
  }
  if (found.length === 0) return { output: null, found };

  const pixels = context.getImageData(0, 0, width, height);
  const scratch = createCanvas(1, 1).getContext("2d");
  coverPixels(
    pixels,
    found.map(({ box }, id) => ({ id, region: box, cover: options.cover })),
    canvasTextRenderer(() => scratch),
  );
  context.putImageData(pixels, 0, 0);
  // Re-encoding from pixels carries no EXIF or other metadata over.
  const format = OUTPUT_FORMATS[extname(target).toLowerCase()] ?? "png";
  const output =
    format === "png"
      ? await canvas.encode("png")
      : await canvas.encode(format, QUALITY);
  return { output, found };
}

async function redact(args: Record<string, unknown>): Promise<ToolResult> {
  const { path } = args;
  if (typeof path !== "string" || path === "") {
    return fail("Missing `path`: give the absolute path of the image.");
  }
  if (!isAbsolute(path))
    return fail(`\`path\` must be absolute, got "${path}".`);
  const extension = extname(path).toLowerCase();
  if (!INPUT_EXTENSIONS.includes(extension)) {
    return fail(
      `Unsupported file type "${extension || "none"}". Accepted: ${INPUT_EXTENSIONS.join(", ")}.`,
    );
  }

  const overwrite = args.overwrite === true;
  let target: string;
  let cover: Cover;
  let enabled: readonly Toggle[];
  let terms: Term[];
  try {
    target = parseTarget(path, args.output_path);
    cover = parseCover(args);
    enabled = parseCategories(args.categories);
    terms = parseTerms(args);
  } catch (error) {
    if (error instanceof BadRequest) return fail(error.message);
    throw error;
  }

  let size: number;
  try {
    size = (await stat(path)).size;
  } catch {
    return fail(`Could not find "${path}".`);
  }
  if (size > MAX_INPUT_BYTES) {
    return fail("The file is larger than the 50 MB limit.");
  }
  if (!overwrite && (await exists(target))) return fail(alreadyExists(target));

  let result: Awaited<ReturnType<typeof detectAndCover>>;
  try {
    result = await detectAndCover(await readFile(path), target, {
      enabled,
      terms,
      cover,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return fail(`Could not process "${path}" (${reason}).`);
  }

  const { output, found } = result;
  if (!output) {
    return reply({
      covered: 0,
      output_path: null,
      note: "Nothing was detected, so no file was written. This does not prove the image is safe to share: OCR can miss text.",
    });
  }

  try {
    // "wx" fails with EEXIST if the file appeared after the check above.
    await writeFile(target, output, { flag: overwrite ? "w" : "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      return fail(alreadyExists(target));
    }
    const reason = error instanceof Error ? error.message : String(error);
    return fail(`Could not write "${target}" (${reason}).`);
  }

  // Categories and places only: the text that was found never leaves the file.
  return reply({
    output_path: target,
    covered: found.length,
    boxes: found.map(({ category, box }) => ({ category, ...box })),
    note: "Review the image before sharing it: OCR can miss text.",
    ...(cover.type === "pixelate" || cover.type === "blur"
      ? {
          warning:
            "Pixelate and blur are not redaction: the text can often be recovered. Use a solid cover for secrets.",
        }
      : {}),
  });
}

export const tools: ToolDefinition[] = [
  {
    name: "mask_redact",
    title: "Hide secrets in a screenshot",
    description:
      "Reads a local image with OCR on this machine, finds passwords, API keys, tokens and personal data, " +
      "covers them in the pixels and writes a new file (<name>-redacted next to the image, or output_path). " +
      "Returns what was covered by category and position, never the text. Nothing is sent over the network. " +
      "Detection can miss things, so the result needs a look before it is shared.",
    inputSchema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: `Absolute path of the image. Accepted: ${INPUT_EXTENSIONS.join(", ")}.`,
        },
        output_path: {
          type: "string",
          description:
            "Absolute path of the covered copy (.png, .jpg, .jpeg or .webp). Defaults to <name>-redacted next to the image.",
        },
        overwrite: {
          type: "boolean",
          description:
            "Replace the output file if it exists. Defaults to false.",
        },
        categories: {
          type: "array",
          items: { type: "string", enum: [...TOGGLES] },
          description: "What to look for. Defaults to all of them.",
        },
        terms: {
          type: "array",
          items: { type: "string" },
          description: "Extra words or phrases to hide, case insensitive.",
        },
        patterns: {
          type: "array",
          items: { type: "string" },
          description: "Extra regular expressions (RE2) to hide.",
        },
        cover: {
          type: "string",
          enum: COVERS,
          description:
            "How to cover. Defaults to solid. pixelate and blur are not redaction.",
        },
        color: {
          type: "string",
          description:
            "Hex colour of solid, label, hatch and replace covers. Defaults to #000000.",
        },
        text: {
          type: "string",
          description: "Text written by the label and replace covers.",
        },
        strength: {
          type: "number",
          description:
            "Strength of pixelate and blur, 5 to 100. Defaults to 40.",
        },
      },
      required: ["path"],
      additionalProperties: false,
    },
    // overwrite: true replaces an existing file, so the tool can destroy content.
    annotations: { readOnlyHint: false, destructiveHint: true },
    run: redact,
  },
];
