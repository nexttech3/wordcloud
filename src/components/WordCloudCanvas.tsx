import React, { useMemo, useRef, useState } from "react";
import {
  CloudDesignConfig,
  computeWordCloudLayout,
  getCategoryColor,
  getFontFamilyCss,
  PALETTE_PRESETS,
  PlacedWord,
} from "../utils/cloudLayout";
import { InteractionStepTrace, WordCluster } from "../utils/portugueseNlp";
import { Download, Maximize2, Sparkles, ZoomIn, ZoomOut } from "lucide-react";

interface WordCloudCanvasProps {
  clusters: WordCluster[];
  design: CloudDesignConfig;
  selectedClusterId: string | null;
  onSelectCluster: (id: string) => void;
  isLoadingAi: boolean;
  liveTraces: InteractionStepTrace[];
  onRunAnalysis?: () => void;
  hasInputData?: boolean;
  inputSummary?: string;
}

export const WordCloudCanvas: React.FC<WordCloudCanvasProps> = ({
  clusters,
  design,
  selectedClusterId,
  onSelectCluster,
  isLoadingAi,
  liveTraces,
  onRunAnalysis,
  hasInputData = false,
  inputSummary,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [hoveredWord, setHoveredWord] = useState<PlacedWord | null>(null);

  const palette = useMemo(
    () =>
      PALETTE_PRESETS.find((p) => p.id === design.paletteId) ||
      PALETTE_PRESETS[0],
    [design.paletteId]
  );

  const placedWords = useMemo(
    () => computeWordCloudLayout(clusters, design, 960, 520),
    [clusters, design]
  );

  const activeCategories = useMemo(() => {
    const set = new Set<string>();
    for (const c of clusters) {
      if (c.category) set.add(c.category);
    }
    return Array.from(set).slice(0, 6);
  }, [clusters]);

  const fontFamily = getFontFamilyCss(design.fontPreset);

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const svgData = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `lexiconuvem-intercept-${design.paletteId}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPng = async () => {
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
    } catch {
      // Proceed with available fonts
    }

    const canvas = document.createElement("canvas");
    canvas.width = 1920;
    canvas.height = 1040;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw at 2x resolution matching the 960x520 SVG coordinate space
    ctx.save();
    ctx.scale(2, 2);

    for (const item of placedWords) {
      const synonymCount = item.cluster.synonyms.length;
      const badgeText =
        design.showSynonymBadgeCount && synonymCount > 1
          ? `+${synonymCount - 1}`
          : "";

      ctx.save();
      ctx.translate(item.x, item.y);
      if (item.rotation !== 0) {
        ctx.rotate((item.rotation * Math.PI) / 180);
      }

      ctx.fillStyle = item.color;
      ctx.font = `${item.fontWeight} ${item.fontSize}px ${fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      const baselineY = item.fontSize * 0.22;
      ctx.fillText(item.cluster.canonical, 0, baselineY);

      if (badgeText) {
        const canonicalWidth = ctx.measureText(item.cluster.canonical).width;
        const badgeFontSize = Math.max(10, Math.round(item.fontSize * 0.36));
        ctx.globalAlpha = 0.82;
        ctx.font = `600 ${badgeFontSize}px 'JetBrains Mono', monospace`;
        ctx.textAlign = "left";
        ctx.fillText(
          badgeText,
          canonicalWidth / 2 + 3,
          baselineY - item.fontSize * 0.35
        );
      }

      ctx.restore();
    }

    ctx.restore();

    const pngUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = `lexiconuvem-intercept-${design.paletteId}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportCsv = () => {
    const header =
      "Termo Canonico,Ocorrencias Totais,Respondentes Unicos,% Respondentes,Relevancia Estrategica,Eixo Tematico,Sinonimos Aglutinados\n";
    const rows = clusters
      .map((c) => {
        const syns = c.synonyms.map((s) => `${s.word} (${s.count})`).join("; ");
        const respCount =
          typeof c.respondentCount === "number" ? c.respondentCount : "";
        const respPct =
          typeof c.respondentPct === "number" ? `${c.respondentPct}%` : "";
        return `"${c.canonical.replace(/"/g, '""')}",${c.totalCount},${respCount},${respPct},${c.strategicScore},"${c.category}","${syns.replace(/"/g, '""')}"`;
      })
      .join("\n");
    const blob = new Blob(["\uFEFF" + header + rows], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "lexiconuvem-intercept-sinonimos.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const latestTrace = liveTraces[liveTraces.length - 1];

  return (
    <section
      id="nuvem"
      aria-label="Visualização da Nuvem de Palavras"
      className="border border-slate-200 bg-white rounded-xl overflow-hidden"
    >
      {/* Top Bar of Canvas Studio */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span className="font-semibold text-slate-900 text-sm">
            Estúdio Visual de Aglutinação
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">
            {clusters.length} conceitos exibidos
          </span>
          <span aria-hidden="true">·</span>
          <span>Clique em qualquer termo para inspecionar sinônimos</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center border border-slate-200 rounded-lg bg-white p-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}
              aria-label="Reduzir zoom da nuvem"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-mono-tabular text-slate-700">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
              aria-label="Aumentar zoom da nuvem"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Restaurar zoom padrão"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div id="exportar" className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportSvg}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar SVG
            </button>
            <button
              type="button"
              onClick={handleExportPng}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar PNG
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          </div>
        </div>
      </div>

      {/* Main SVG Word Cloud Viewport */}
      <div
        className="relative w-full overflow-hidden transition-colors duration-200"
        style={{
          backgroundColor: palette.background,
          minHeight: "480px",
        }}
      >
        {isLoadingAi && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/85 backdrop-blur-xs text-white px-6 text-center">
            <div className="w-8 h-8 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-base font-semibold tracking-wide">
              {latestTrace
                ? latestTrace.title
                : "Executando Pipeline Interactions API..."}
            </p>
            <p className="text-xs text-slate-300 mt-1.5 max-w-xl leading-relaxed">
              {latestTrace
                ? latestTrace.detail
                : "Passo 1: Lendo todas as respostas abertas e refletindo sobre a pergunta geradora..."}
            </p>
            {liveTraces.length > 1 && (
              <div className="mt-4 text-[11px] font-mono-tabular text-indigo-300">
                {liveTraces.length} etapas de reflexão concluídas em tempo real
              </div>
            )}
          </div>
        )}

        {clusters.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 px-6 text-center space-y-3">
            <p
              className={`text-base font-semibold ${
                palette.isDark ? "text-slate-100" : "text-slate-900"
              }`}
            >
              {hasInputData
                ? "Pronto para análise com Agentes Antigravity"
                : "Envie um CSV ou cole respostas para iniciar"}
            </p>
            <p
              className={`text-xs max-w-lg leading-relaxed ${
                palette.isDark ? "text-slate-300" : "text-slate-600"
              }`}
            >
              {inputSummary ||
                "Nenhum tema ou categoria é fixado previamente: 2 agentes analisam 100% das respostas ao vivo usando o System Prompt e a pergunta do cabeçalho do CSV, e o classificador organiza os eixos emergentes na mesma sessão."}
            </p>
            {hasInputData && onRunAnalysis && !isLoadingAi && (
              <button
                type="button"
                onClick={onRunAnalysis}
                className="mt-2 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                Iniciar Análise (2 Agentes + Classificador)
              </button>
            )}
          </div>
        ) : (
          <svg
            ref={svgRef}
            data-testid="wordcloud-svg"
            viewBox="0 0 960 520"
            className="w-full h-[480px] select-none block"
            role="group"
            aria-label="Nuvem de palavras estratégicas em português com sinônimos aglutinados"
          >
            <rect
              x="0"
              y="0"
              width="960"
              height="520"
              fill={palette.background}
            />
            <g
              transform={`translate(480, 260) scale(${zoom}) translate(-480, -260)`}
            >
              {placedWords.map((item) => {
                const isSelected = selectedClusterId === item.cluster.id;
                const isHovered = hoveredWord?.cluster.id === item.cluster.id;
                const synonymCount = item.cluster.synonyms.length;

                return (
                  <g
                    key={item.cluster.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Inspecionar conceito ${item.cluster.canonical} (${item.cluster.totalCount} ocorrências)`}
                    transform={`translate(${item.x}, ${item.y}) rotate(${item.rotation})`}
                    onClick={() => onSelectCluster(item.cluster.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectCluster(item.cluster.id);
                      }
                    }}
                    onMouseEnter={() => setHoveredWord(item)}
                    onMouseLeave={() => setHoveredWord(null)}
                    className="cursor-pointer transition-opacity duration-150 focus:outline-none"
                    style={{
                      opacity: isHovered || isSelected ? 1 : 0.92,
                    }}
                  >
                    {(isSelected || isHovered) && (
                      <rect
                        x={-item.width / 2 - 4}
                        y={-item.fontSize * 0.82}
                        width={item.width + 8}
                        height={item.fontSize * 1.15}
                        rx={6}
                        fill={
                          isSelected
                            ? palette.isDark
                              ? "#1E293B"
                              : "#EEF2FF"
                            : palette.isDark
                              ? "#1E293B80"
                              : "#F1F5F9"
                        }
                        stroke={
                          isSelected
                            ? palette.isDark
                              ? "#818CF8"
                              : "#4338CA"
                            : "transparent"
                        }
                        strokeWidth={1.5}
                      />
                    )}
                    <text
                      textAnchor="middle"
                      dominantBaseline="alphabetic"
                      y={item.fontSize * 0.22}
                      fill={item.color}
                      fontFamily={fontFamily}
                      fontSize={item.fontSize}
                      fontWeight={item.fontWeight}
                    >
                      {item.cluster.canonical}
                      {design.showSynonymBadgeCount && synonymCount > 1 && (
                        <tspan
                          fontSize={Math.max(10, Math.round(item.fontSize * 0.36))}
                          dy={-item.fontSize * 0.35}
                          dx={3}
                          opacity={0.82}
                          fontFamily="'JetBrains Mono', monospace"
                        >
                          +{synonymCount - 1}
                        </tspan>
                      )}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        )}

        {/* Live Hover Inspector Overlay at Bottom of Canvas */}
        {hoveredWord && (
          <div
            className={`absolute bottom-3 left-4 right-4 px-4 py-2.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 pointer-events-none ${
              palette.isDark
                ? "bg-slate-900/95 border-slate-700 text-slate-100"
                : "bg-white/95 border-slate-200 text-slate-800 shadow-xs"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm">
                {hoveredWord.cluster.canonical}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular font-semibold">
                {hoveredWord.cluster.totalCount} ocorrências
                {typeof hoveredWord.cluster.respondentCount === "number"
                  ? ` · ${hoveredWord.cluster.respondentCount} respondentes${
                      typeof hoveredWord.cluster.respondentPct === "number"
                        ? ` (${hoveredWord.cluster.respondentPct}%)`
                        : ""
                    }`
                  : ""}
              </span>
              <span aria-hidden="true">·</span>
              <span className="opacity-75">{hoveredWord.cluster.category}</span>
            </div>
            <div className="font-mono-tabular opacity-85 truncate max-w-xl">
              Sinônimos aglutinados:{" "}
              {hoveredWord.cluster.synonyms
                .map((s) => `${s.word} (${s.count})`)
                .join(" · ")}
            </div>
          </div>
        )}
      </div>

      {/* Category Color Legend & Metadata Bar (Clean unboxed typography, zero pills) */}
      <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-medium text-slate-800">Eixos Temáticos:</span>
          {activeCategories.map((cat, idx) => (
            <React.Fragment key={cat}>
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span
                className="font-medium"
                style={{
                  color: palette.isDark
                    ? "#334155"
                    : getCategoryColor(palette, cat, idx),
                }}
              >
                {cat}
              </span>
            </React.Fragment>
          ))}
        </div>
        <div className="font-mono-tabular text-slate-500">
          sobrescrito +N indica quantas variações/sinônimos foram fundidos no termo
        </div>
      </div>
    </section>
  );
};
