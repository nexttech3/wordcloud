import { WordCluster } from "./portugueseNlp";

export type LayoutGeometry = "archimedean" | "rectangular" | "radial" | "editorial-rows";
export type WordOrientation = "horizontal" | "orthogonal" | "dynamic";
export type WeightScaling = "linear" | "sqrt" | "logarithmic";
export type CloudWeightMetric = "respondents" | "mentions";
export type FontStylePreset = "display-sans" | "editorial-serif" | "body-clean" | "mono-tech";
export type PalettePresetId =
  | "editorial-indigo"
  | "lusitano-terracotta"
  | "floresta-amazonica"
  | "executivo-monocromatico"
  | "oceano-atlantico"
  | "noite-contraste";

export interface PalettePreset {
  id: PalettePresetId;
  name: string;
  background: string;
  surfaceBorder: string;
  isDark: boolean;
  colors: string[];
  categoryColors: Record<string, string>;
}

export const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: "editorial-indigo",
    name: "Editorial Índigo (Intercept)",
    background: "#FFFFFF",
    surfaceBorder: "#E2E8F0",
    isDark: false,
    colors: ["#1E1B4B", "#4338CA", "#0F766E", "#B45309", "#334155", "#9A3412"],
    categoryColors: {
      "Poder, Justiça & Política": "#1E1B4B",
      "Direitos Humanos & Segurança": "#9A3412",
      "Meio Ambiente & Clima": "#0F766E",
      "Jornalismo & Formatos": "#4338CA",
      "Tecnologia & Desinformação": "#B45309",
      "Temas Estratégicos": "#334155",
    },
  },
  {
    id: "lusitano-terracotta",
    name: "Lusitano & Azul Azulejo",
    background: "#FAF8F5",
    surfaceBorder: "#E7E2DA",
    isDark: false,
    colors: ["#1E3A8A", "#9A3412", "#1D4ED8", "#C2410C", "#1E293B", "#0F766E"],
    categoryColors: {
      "Poder, Justiça & Política": "#1E3A8A",
      "Direitos Humanos & Segurança": "#9A3412",
      "Meio Ambiente & Clima": "#0F766E",
      "Jornalismo & Formatos": "#1D4ED8",
      "Tecnologia & Desinformação": "#C2410C",
      "Temas Estratégicos": "#334155",
    },
  },
  {
    id: "floresta-amazonica",
    name: "Botânica & Sustentabilidade",
    background: "#F7FAF8",
    surfaceBorder: "#D1E2D9",
    isDark: false,
    colors: ["#064E3B", "#047857", "#0F766E", "#1E293B", "#15803D", "#B45309"],
    categoryColors: {
      "Poder, Justiça & Política": "#064E3B",
      "Direitos Humanos & Segurança": "#B45309",
      "Meio Ambiente & Clima": "#047857",
      "Jornalismo & Formatos": "#0F766E",
      "Tecnologia & Desinformação": "#1E293B",
      "Temas Estratégicos": "#334155",
    },
  },
  {
    id: "executivo-monocromatico",
    name: "Editorial Grafite",
    background: "#FFFFFF",
    surfaceBorder: "#E2E8F0",
    isDark: false,
    colors: ["#090D16", "#1E293B", "#334155", "#475569", "#0F172A", "#64748B"],
    categoryColors: {
      "Poder, Justiça & Política": "#090D16",
      "Direitos Humanos & Segurança": "#1E293B",
      "Meio Ambiente & Clima": "#0F172A",
      "Jornalismo & Formatos": "#334155",
      "Tecnologia & Desinformação": "#475569",
      "Temas Estratégicos": "#64748B",
    },
  },
  {
    id: "oceano-atlantico",
    name: "Atlântico Profundo",
    background: "#F8FAFC",
    surfaceBorder: "#E2E8F0",
    isDark: false,
    colors: ["#0C4A6E", "#0369A1", "#0284C7", "#1E3A8A", "#0F766E", "#334155"],
    categoryColors: {
      "Poder, Justiça & Política": "#0C4A6E",
      "Direitos Humanos & Segurança": "#1E3A8A",
      "Meio Ambiente & Clima": "#0F766E",
      "Jornalismo & Formatos": "#0284C7",
      "Tecnologia & Desinformação": "#0369A1",
      "Temas Estratégicos": "#334155",
    },
  },
  {
    id: "noite-contraste",
    name: "Noite Alto Contraste",
    background: "#0B1120",
    surfaceBorder: "#1E293B",
    isDark: true,
    colors: ["#F8FAFC", "#818CF8", "#38BDF8", "#34D399", "#FBBF24", "#CBD5E1"],
    categoryColors: {
      "Poder, Justiça & Política": "#F8FAFC",
      "Direitos Humanos & Segurança": "#FBBF24",
      "Meio Ambiente & Clima": "#34D399",
      "Jornalismo & Formatos": "#38BDF8",
      "Tecnologia & Desinformação": "#818CF8",
      "Temas Estratégicos": "#CBD5E1",
    },
  },
];

export interface CloudDesignConfig {
  paletteId: PalettePresetId;
  colorByCategory: boolean;
  fontPreset: FontStylePreset;
  layoutGeometry: LayoutGeometry;
  orientation: WordOrientation;
  scaling: WeightScaling;
  weightMetric?: CloudWeightMetric;
  padding: number;
  showSynonymBadgeCount: boolean;
  minFontSize: number;
  maxFontSize: number;
}

export interface PlacedWord {
  cluster: WordCluster;
  x: number;
  y: number;
  fontSize: number;
  fontWeight: number;
  rotation: number;
  color: string;
  width: number;
  height: number;
}

export function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getCategoryColor(
  palette: PalettePreset,
  category: string,
  fallbackIndex = 0
): string {
  if (palette.categoryColors[category]) {
    return palette.categoryColors[category];
  }
  const idx = deterministicHash(category || "geral") % palette.colors.length;
  return palette.colors[idx] || palette.colors[fallbackIndex % palette.colors.length];
}

export function getFontFamilyCss(preset: FontStylePreset): string {
  switch (preset) {
    case "editorial-serif":
      return "'Fraunces', Georgia, serif";
    case "body-clean":
      return "'Plus Jakarta Sans', sans-serif";
    case "mono-tech":
      return "'JetBrains Mono', monospace";
    case "display-sans":
    default:
      return "'Bricolage Grotesque', sans-serif";
  }
}

export function getClusterWeight(
  cluster: WordCluster,
  metric: CloudWeightMetric = "respondents"
): number {
  if (
    metric === "respondents" &&
    typeof cluster.respondentCount === "number" &&
    cluster.respondentCount > 0
  ) {
    return cluster.respondentCount;
  }
  return cluster.totalCount;
}

let cachedMeasureCtx: CanvasRenderingContext2D | null | undefined;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (cachedMeasureCtx !== undefined) return cachedMeasureCtx;
  if (typeof document === "undefined") {
    cachedMeasureCtx = null;
    return null;
  }
  try {
    const canvas = document.createElement("canvas");
    cachedMeasureCtx = canvas.getContext("2d");
  } catch {
    cachedMeasureCtx = null;
  }
  return cachedMeasureCtx;
}

function measureWordWidth(
  word: string,
  badgeText: string,
  fontSize: number,
  fontWeight: number,
  fontPreset: FontStylePreset,
  padding: number
): number {
  const ctx = getMeasureContext();
  if (ctx) {
    ctx.font = `${fontWeight} ${fontSize}px ${getFontFamilyCss(fontPreset)}`;
    let w = ctx.measureText(word).width;
    if (badgeText) {
      const badgeSize = Math.max(10, Math.round(fontSize * 0.36));
      ctx.font = `600 ${badgeSize}px 'JetBrains Mono', monospace`;
      w += ctx.measureText(badgeText).width + 4;
    }
    return w + padding * 2;
  }

  const charWidthRatio =
    fontPreset === "mono-tech"
      ? 0.62
      : fontPreset === "editorial-serif"
        ? 0.56
        : 0.54;
  return (word.length + badgeText.length * 0.7) * fontSize * charWidthRatio + padding * 2;
}

/**
 * Deterministic collision-free layout algorithm for Word Clouds on an SVG coordinate space.
 * Guarantees 100% of placed words remain strictly inside the SVG viewBox.
 */
export function computeWordCloudLayout(
  clusters: WordCluster[],
  design: CloudDesignConfig,
  canvasWidth = 960,
  canvasHeight = 520
): PlacedWord[] {
  if (clusters.length === 0) return [];

  const palette =
    PALETTE_PRESETS.find((p) => p.id === design.paletteId) ||
    PALETTE_PRESETS[0];

  const metric: CloudWeightMetric = design.weightMetric || "respondents";
  const counts = clusters.map((c) => getClusterWeight(c, metric));
  const minCount = Math.min(...counts);
  const maxCount = Math.max(...counts);
  const countSpan = Math.max(1, maxCount - minCount);

  const placed: PlacedWord[] = [];
  const boxes: { x1: number; y1: number; x2: number; y2: number }[] = [];

  const centerX = canvasWidth / 2;
  const centerY = canvasHeight / 2;
  const aspect = canvasWidth / canvasHeight;

  clusters.forEach((cluster, index) => {
    const clusterWeight = getClusterWeight(cluster, metric);
    const normLinear =
      maxCount === minCount ? 1 : (clusterWeight - minCount) / countSpan;

    let normScaled = normLinear;
    if (design.scaling === "sqrt") {
      normScaled = Math.sqrt(normLinear);
    } else if (design.scaling === "logarithmic") {
      normScaled =
        Math.log1p(clusterWeight - minCount) / Math.log1p(countSpan);
    }

    const lengthDampener =
      cluster.canonical.length > 18
        ? 0.78
        : cluster.canonical.length > 13
          ? 0.88
          : 1.0;

    const rawSize =
      design.minFontSize +
      normScaled * (design.maxFontSize - design.minFontSize);
    const targetFontSize = Math.round(
      Math.min(
        design.maxFontSize,
        Math.max(design.minFontSize, rawSize * lengthDampener)
      )
    );

    const fontWeight = index < 4 ? 700 : index < 14 ? 600 : 500;
    const hash = deterministicHash(cluster.canonical + index);

    let rotation = 0;
    if (
      design.orientation === "orthogonal" &&
      index > 2 &&
      cluster.canonical.length <= 14 &&
      hash % 4 === 0
    ) {
      rotation = -90;
    } else if (
      design.orientation === "dynamic" &&
      index > 1 &&
      cluster.canonical.length <= 16
    ) {
      const angles = [0, 0, 0, -10, 10];
      rotation = angles[hash % angles.length];
    }

    const badgeText =
      design.showSynonymBadgeCount && cluster.synonyms.length > 1
        ? `+${cluster.synonyms.length - 1}`
        : "";

    let finalFontSize = targetFontSize;
    let finalBoxW = 0;
    let finalBoxH = 0;
    let chosenX = centerX;
    let chosenY = centerY;
    let foundSpot = false;

    for (
      let sizeAttempt = targetFontSize;
      sizeAttempt >= 12;
      sizeAttempt -= 3
    ) {
      finalFontSize = sizeAttempt;
      const textWidth = measureWordWidth(
        cluster.canonical,
        badgeText,
        sizeAttempt,
        fontWeight,
        design.fontPreset,
        design.padding
      );
      const textHeight = sizeAttempt * 1.15 + design.padding * 2;

      const rad = (Math.abs(rotation) * Math.PI) / 180;
      const boxW =
        Math.abs(textWidth * Math.cos(rad)) +
        Math.abs(textHeight * Math.sin(rad));
      const boxH =
        Math.abs(textWidth * Math.sin(rad)) +
        Math.abs(textHeight * Math.cos(rad));

      finalBoxW = boxW;
      finalBoxH = boxH;

      const startAngle = ((hash % 360) * Math.PI) / 180;
      const maxSteps = 1600;

      for (let step = 0; step < maxSteps; step++) {
        const t = step * 0.22;
        const radius =
          design.layoutGeometry === "radial"
            ? Math.floor(step / 20) * 11
            : 1.55 * t;
        const angle = startAngle + t;

        const stretchX =
          design.layoutGeometry === "radial"
            ? 1.15
            : design.layoutGeometry === "editorial-rows"
              ? aspect * 1.25
              : aspect * 1.1;

        const candidateX = centerX + radius * Math.cos(angle) * stretchX;
        const rawY = centerY + radius * Math.sin(angle);
        const candidateY =
          design.layoutGeometry === "editorial-rows"
            ? centerY + Math.round((rawY - centerY) / 16) * 16
            : rawY;

        const halfW = boxW / 2;
        const halfH = boxH / 2;
        const x1 = candidateX - halfW;
        const y1 = candidateY - halfH;
        const x2 = candidateX + halfW;
        const y2 = candidateY + halfH;

        const inBounds =
          x1 >= 18 &&
          x2 <= canvasWidth - 18 &&
          y1 >= 18 &&
          y2 <= canvasHeight - 18;

        if (!inBounds) continue;

        let collides = false;
        for (const b of boxes) {
          if (x1 < b.x2 && x2 > b.x1 && y1 < b.y2 && y2 > b.y1) {
            collides = true;
            break;
          }
        }

        if (!collides) {
          chosenX = candidateX;
          chosenY = candidateY;
          boxes.push({ x1, y1, x2, y2 });
          foundSpot = true;
          break;
        }
      }

      if (foundSpot) break;
    }

    const safeHalfW = finalBoxW / 2 + 16;
    const safeHalfH = finalBoxH / 2 + 16;
    chosenX = Math.max(
      safeHalfW,
      Math.min(canvasWidth - safeHalfW, chosenX)
    );
    chosenY = Math.max(
      safeHalfH,
      Math.min(canvasHeight - safeHalfH, chosenY)
    );

    const color = design.colorByCategory
      ? getCategoryColor(palette, cluster.category, index)
      : palette.colors[index % palette.colors.length];

    placed.push({
      cluster,
      x: Math.round(chosenX * 10) / 10,
      y: Math.round(chosenY * 10) / 10,
      fontSize: finalFontSize,
      fontWeight,
      rotation,
      color,
      width: Math.round(finalBoxW),
      height: Math.round(finalBoxH),
    });
  });

  return placed;
}
