import type { Category } from "../src/core/detect/categories.ts";
import type { OcrBox } from "../src/core/ocr/types.ts";

export type TruthCategory = Exclude<Category, "custom">;

export interface TruthSecret {
  category: TruthCategory;
  // Split after the first characters so the committed ground truth does not match
  // the token patterns of secret scanners; join it with secretText().
  text: [head: string, tail: string];
  // One box per rendered line of the secret, in image pixels.
  boxes: OcrBox[];
}

export interface Truth {
  id: string;
  scene: string;
  language: "en" | "pt";
  theme: "light" | "dark";
  fonts: string;
  fontSize: number;
  degradation: { jpeg?: number; scale?: number };
  image: string;
  width: number;
  height: number;
  secrets: TruthSecret[];
}

export interface Proposal {
  category: Category;
  box: OcrBox;
}

// A secret counts as detected when proposals hide at least this share of its pixels, and as
// fully covered at the higher share.
export const DETECTED_COVERAGE = 0.5;
export const FULL_COVERAGE = 0.9;
// A proposal is right when this share of the smaller of the two boxes lies inside a secret.
export const PROPOSAL_OVERLAP = 0.5;

export interface SecretScore {
  category: TruthCategory;
  // The OCR text contains the secret exactly (whitespace aside).
  read: boolean;
  // Share of the secret's pixels under any proposal, 0 to 1.
  coverage: number;
  detected: boolean;
  full: boolean;
  // Some proposal over the secret has the secret's own category.
  rightCategory: boolean;
}

export interface ProposalScore {
  category: Category;
  right: boolean;
}

export interface ImageScore {
  id: string;
  scene: string;
  language: string;
  theme: string;
  fontSize: number;
  degradation: string;
  secrets: SecretScore[];
  proposals: ProposalScore[];
  ms: number;
}

const area = (box: OcrBox) => box.width * box.height;

function intersection(a: OcrBox, b: OcrBox): OcrBox | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  return right > x && bottom > y
    ? { x, y, width: right - x, height: bottom - y }
    : null;
}

// Area of the union of boxes, by sweeping the cells that their edges cut the plane into.
export function unionArea(boxes: readonly OcrBox[]): number {
  const xs = [...new Set(boxes.flatMap((b) => [b.x, b.x + b.width]))].sort(
    (a, b) => a - b,
  );
  let total = 0;
  for (let i = 0; i + 1 < xs.length; i++) {
    const left = xs[i] as number;
    const right = xs[i + 1] as number;
    const spans = boxes
      .filter((b) => b.x <= left && b.x + b.width >= right)
      .map((b) => [b.y, b.y + b.height] as const)
      .sort((a, b) => a[0] - b[0]);
    let covered = 0;
    let end = Number.NEGATIVE_INFINITY;
    for (const [from, to] of spans) {
      covered += Math.max(0, to - Math.max(from, end));
      end = Math.max(end, to);
    }
    total += covered * (right - left);
  }
  return total;
}

function coverage(secret: readonly OcrBox[], proposals: readonly OcrBox[]) {
  const total = unionArea(secret);
  if (total === 0) return 0;
  const inside = proposals.flatMap((p) =>
    secret.map((s) => intersection(p, s)).filter((b) => b !== null),
  );
  return Math.min(1, unionArea(inside) / total);
}

export const secretText = (secret: TruthSecret) => secret.text.join("");

const squash = (text: string) => text.replace(/\s+/g, "");

export function degradationLabel({ jpeg, scale }: Truth["degradation"]) {
  const parts = [];
  if (jpeg !== undefined) parts.push(`JPEG q${jpeg}`);
  if (scale !== undefined && scale !== 1) parts.push(`scale ${scale}`);
  return parts.join(" + ") || "none";
}

export function scoreImage(
  truth: Truth,
  ocrText: string,
  proposals: readonly Proposal[],
  ms: number,
): ImageScore {
  const text = squash(ocrText);
  const secrets = truth.secrets.map((secret): SecretScore => {
    const over = proposals.filter((p) =>
      secret.boxes.some((box) => intersection(p.box, box)),
    );
    const share = coverage(
      secret.boxes,
      proposals.map((p) => p.box),
    );
    return {
      category: secret.category,
      read: text.includes(squash(secretText(secret))),
      coverage: share,
      detected: share >= DETECTED_COVERAGE,
      full: share >= FULL_COVERAGE,
      rightCategory: over.some((p) => p.category === secret.category),
    };
  });
  const proposalScores = proposals.map((p): ProposalScore => {
    const right = truth.secrets.some((secret) =>
      secret.boxes.some((box) => {
        const common = intersection(p.box, box);
        return (
          common !== null &&
          area(common) >= PROPOSAL_OVERLAP * Math.min(area(p.box), area(box))
        );
      }),
    );
    return { category: p.category, right };
  });
  return {
    id: truth.id,
    scene: truth.scene,
    language: truth.language,
    theme: truth.theme,
    fontSize: truth.fontSize,
    degradation: degradationLabel(truth.degradation),
    secrets,
    proposals: proposalScores,
    ms,
  };
}

export interface CategoryStats {
  secrets: number;
  read: number;
  detected: number;
  full: number;
  rightCategory: number;
  coverageSum: number;
  // Proposals whose category is this one, and how many of them sit on a secret.
  proposals: number;
  rightProposals: number;
}

const empty = (): CategoryStats => ({
  secrets: 0,
  read: 0,
  detected: 0,
  full: 0,
  rightCategory: 0,
  coverageSum: 0,
  proposals: 0,
  rightProposals: 0,
});

export type Summary = Record<string, CategoryStats>;

// Stats per category plus an "all" row over every secret and every proposal.
export function summarize(images: readonly ImageScore[]): Summary {
  const summary: Summary = { all: empty() };
  const row = (name: string) => {
    summary[name] ??= empty();
    return summary[name] as CategoryStats;
  };
  for (const image of images) {
    for (const s of image.secrets) {
      for (const stats of [row(s.category), row("all")]) {
        stats.secrets += 1;
        stats.read += Number(s.read);
        stats.detected += Number(s.detected);
        stats.full += Number(s.full);
        stats.rightCategory += Number(s.rightCategory);
        stats.coverageSum += s.coverage;
      }
    }
    for (const p of image.proposals) {
      for (const stats of [row(p.category), row("all")]) {
        stats.proposals += 1;
        stats.rightProposals += Number(p.right);
      }
    }
  }
  return summary;
}

export const ratio = (part: number, whole: number) =>
  whole === 0 ? Number.NaN : part / whole;

export interface Thresholds {
  // Lowest share of detected secrets per category.
  recall: Record<string, number>;
  // Lowest share of proposals that sit on a secret, over the whole set.
  precision: number;
}

export function failures(summary: Summary, thresholds: Thresholds): string[] {
  const problems: string[] = [];
  for (const [category, minimum] of Object.entries(thresholds.recall)) {
    const stats = summary[category];
    const recall = stats ? ratio(stats.detected, stats.secrets) : Number.NaN;
    if (!(recall >= minimum)) {
      problems.push(
        `${category} recall ${Number.isNaN(recall) ? "n/a" : recall.toFixed(2)} is below ${minimum}`,
      );
    }
  }
  const all = summary.all as CategoryStats;
  const precision = ratio(all.rightProposals, all.proposals);
  if (!(precision >= thresholds.precision)) {
    problems.push(
      `precision ${precision.toFixed(2)} is below ${thresholds.precision}`,
    );
  }
  return problems;
}
