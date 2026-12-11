import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CloudDesignConfig,
  computeWordCloudLayout,
  getCategoryColor,
  getFontFamilyCss,
  PALETTE_PRESETS,
  PlacedWord,
} from "../utils/cloudLayout";
import { InteractionStepTrace, WordCluster } from "../utils/portugueseNlp";
import {
  Activity,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Maximize2,
  Sparkles,
  Terminal,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

type StageStatus = "pending" | "running" | "done";

interface PipelineProgressInfo {
  percent: number;
  phaseLabel: string;
  stages: {
    id: "quant" | "qual" | "classifier";
    label: string;
    status: StageStatus;
  }[];
}

function formatDurationMmSs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getPhaseBadgeMeta(phase: InteractionStepTrace["phase"]): {
  label: string;
  className: string;
} {
  switch (phase) {
    case "agent-quantitative":
      return {
        label: "AGENTE 1 · PYTHON",
        className: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
      };
    case "agent-qualitative":
      return {
        label: "AGENTE 2 · QUALITATIVO",
        className: "bg-violet-500/15 text-violet-300 border-violet-500/30",
      };
    case "stage2-classifier":
      return {
        label: "ETAPA 2 · CLASSIFICADOR",
        className: "bg-indigo-500/20 text-indigo-300 border-indigo-400/40",
      };
    case "dual-agent-merge":
      return {
        label: "FINALIZADO",
        className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
      };
    default:
      return {
        label: "PIPELINE",
        className: "bg-slate-700/60 text-slate-300 border-slate-600",
      };
  }
}

export function computePipelineProgress(
  traces: InteractionStepTrace[]
): PipelineProgressInfo {
  const quantTraces = traces.filter((t) => t.phase === "agent-quantitative");
  const qualTraces = traces.filter((t) => t.phase === "agent-qualitative");
  const stage2Traces = traces.filter((t) => t.phase === "stage2-classifier");
  const hasMergeTrace = traces.some((t) => t.phase === "dual-agent-merge");

  const quantDone = quantTraces.some((t) => /conclu[ií]do/i.test(t.title));
  const quantStatus: StageStatus = quantDone
    ? "done"
    : quantTraces.length > 0
      ? "running"
      : "pending";

  const qualDone = qualTraces.some(
    (t) => t.stepType === "reflection_output" || /conclu[ií]do/i.test(t.title)
  );
  const qualStatus: StageStatus = qualDone
    ? "done"
    : qualTraces.length > 0
      ? "running"
      : "pending";

  const stage2Done =
    hasMergeTrace || stage2Traces.some((t) => /conclu[ií]do/i.test(t.title));
  const stage2Status: StageStatus = stage2Done
    ? "done"
    : stage2Traces.length > 0
      ? "running"
      : "pending";

  let percent = 6;
  if (quantStatus === "done") {
    percent += 32;
  } else if (quantStatus === "running") {
    percent += Math.min(24, 8 + Math.max(0, quantTraces.length - 1) * 4);
  }

  if (qualStatus === "done") {
    percent += 32;
  } else if (qualStatus === "running") {
    percent += Math.min(24, 8 + Math.max(0, qualTraces.length - 1) * 4);
  }

  if (stage2Status === "done") {
    percent = hasMergeTrace ? 100 : Math.max(percent, 96);
  } else if (stage2Status === "running") {
    const stage2Floor = Math.min(92, 72 + Math.max(0, stage2Traces.length - 1) * 5);
    percent = Math.max(percent, stage2Floor);
  }

  const phaseLabel =
    stage2Status !== "pending"
      ? "Fase 2 de 2 — Classificador finalizando"
      : "Fase 1 de 2 — 2 Agentes em paralelo";

  return {
    percent: Math.min(100, Math.max(6, percent)),
    phaseLabel,
    stages: [
      { id: "quant", label: "Agente 1 · Python", status: quantStatus },
      { id: "qual", label: "Agente 2 · Qualitativo", status: qualStatus },
      { id: "classifier", label: "Etapa 2 · Classificador", status: stage2Status },
    ],
  };
}

interface WordCloudCanvasProps {
  clusters: WordCluster[];
  design: CloudDesignConfig;
  selectedClusterId: string | null;
  onSelectCluster: (id: string) => void;
  isLoadingAi: boolean;
  liveTraces: InteractionStepTrace[];
  analysisStartedAt?: number | null;
  lastHeartbeatAt?: number | null;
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
  analysisStartedAt,
  lastHeartbeatAt,
  onRunAnalysis,
  hasInputData = false,
  inputSummary,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const logContainerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [hoveredWord, setHoveredWord] = useState<PlacedWord | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!isLoadingAi) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isLoadingAi]);

  useEffect(() => {
    if (!isLoadingAi || !logContainerRef.current) return;
    logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
  }, [isLoadingAi, liveTraces.length]);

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
  const progress = useMemo(
    () => computePipelineProgress(liveTraces),
    [liveTraces]
  );
  const elapsedMs = analysisStartedAt ? Math.max(0, nowMs - analysisStartedAt) : 0;
  const heartbeatAgeSec = lastHeartbeatAt
    ? Math.max(0, Math.floor((nowMs - lastHeartbeatAt) / 1000))
    : 0;
  const heartbeatHealthy = heartbeatAgeSec <= 15;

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
        {isLoadingAi ? (
          <div className="relative z-20 min-h-[480px] bg-slate-900/95 text-slate-100 p-6 sm:p-8 flex flex-col justify-between gap-5">
            {/* Top Status Row: Phase Label, Timer & Heartbeat */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>{progress.phaseLabel}</span>
                </div>
                <p className="text-base sm:text-lg font-bold text-white leading-snug">
                  {latestTrace
                    ? latestTrace.title
                    : "Iniciando 2 Agentes em paralelo..."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-tabular shrink-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-200">
                  <Clock className="w-3.5 h-3.5 text-indigo-400" />
                  {formatDurationMmSs(elapsedMs)}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                    heartbeatHealthy
                      ? "bg-emerald-950/60 border-emerald-700/50 text-emerald-300"
                      : "bg-amber-950/60 border-amber-700/50 text-amber-300"
                  }`}
                >
                  <Activity
                    className={`w-3.5 h-3.5 ${
                      heartbeatHealthy ? "animate-pulse" : ""
                    }`}
                  />
                  {heartbeatHealthy
                    ? `Conexão ativa · último sinal há ${heartbeatAgeSec}s`
                    : `Sem sinal há ${heartbeatAgeSec}s...`}
                </span>
              </div>
            </div>

            {/* Real Progress Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 line-clamp-1">
                  {latestTrace?.detail ||
                    "Preparando arquivo CSV e instruções dos especialistas..."}
                </span>
                <span className="font-mono-tabular font-bold text-indigo-300 shrink-0 ml-3">
                  {progress.percent}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Progresso da análise com agentes"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress.percent}
                className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden border border-slate-700/80"
              >
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-400 transition-all duration-500 ease-out"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>

            {/* 3 Stage Status Chips */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {progress.stages.map((stage) => (
                <div
                  key={stage.id}
                  className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors ${
                    stage.status === "done"
                      ? "bg-emerald-950/40 border-emerald-700/50 text-emerald-200"
                      : stage.status === "running"
                        ? "bg-indigo-950/60 border-indigo-500/60 text-white"
                        : "bg-slate-800/60 border-slate-700/70 text-slate-400"
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold truncate">
                    {stage.status === "done" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : stage.status === "running" ? (
                      <Loader2 className="w-4 h-4 text-indigo-400 animate-spin shrink-0" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-slate-500 mx-1 shrink-0" />
                    )}
                    <span className="truncate">{stage.label}</span>
                  </div>
                  <span className="text-[11px] font-mono-tabular shrink-0">
                    {stage.status === "done"
                      ? "Concluído"
                      : stage.status === "running"
                        ? "Em andamento"
                        : "Aguardando"}
                  </span>
                </div>
              ))}
            </div>

            {/* Real-Time Execution Log */}
            <div className="border border-slate-800 bg-slate-950/90 rounded-xl overflow-hidden flex flex-col">
              <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-800 bg-slate-950 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-300">
                  <Terminal className="w-3.5 h-3.5 text-indigo-400" />
                  Log em Tempo Real ({liveTraces.length}{" "}
                  {liveTraces.length === 1 ? "evento" : "eventos"})
                </span>
                <span className="font-mono-tabular">
                  Stream NDJSON ativo
                </span>
              </div>

              <div
                ref={logContainerRef}
                className="max-h-56 overflow-y-auto p-3 space-y-2 text-xs"
              >
                {liveTraces.length === 0 ? (
                  <div className="text-slate-500 font-mono-tabular text-[11px] py-2">
                    Aguardando primeiros eventos do servidor...
                  </div>
                ) : (
                  liveTraces.map((tr, idx) => {
                    const badge = getPhaseBadgeMeta(tr.phase);
                    const relSec =
                      analysisStartedAt && tr.timestamp
                        ? `+${formatDurationMmSs(tr.timestamp - analysisStartedAt)}`
                        : `#${idx + 1}`;
                    return (
                      <div
                        key={idx}
                        className="border-b border-slate-800/70 pb-2 last:border-b-0 last:pb-0 space-y-1"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular text-[10px] text-slate-500">
                            {relSec}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold font-mono-tabular ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          <span className="font-semibold text-slate-100">
                            {tr.title}
                          </span>
                        </div>
                        {tr.detail && (
                          <p
                            className={`text-[11px] text-slate-400 leading-relaxed whitespace-pre-wrap break-words pl-1 ${
                              tr.stepType === "code_execution"
                                ? "font-mono-tabular text-slate-300"
                                : ""
                            }`}
                          >
                            {tr.detail.slice(0, 220)}
                            {tr.detail.length > 220 ? "..." : ""}
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        ) : clusters.length === 0 ? (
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
