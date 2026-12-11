import React from "react";
import {
  CloudDesignConfig,
  CloudWeightMetric,
  FontStylePreset,
  LayoutGeometry,
  PALETTE_PRESETS,
  PalettePresetId,
  WeightScaling,
  WordOrientation,
} from "../utils/cloudLayout";

interface DesignStudioBarProps {
  design: CloudDesignConfig;
  onChangeDesign: (updated: CloudDesignConfig) => void;
}

export const DesignStudioBar: React.FC<DesignStudioBarProps> = ({
  design,
  onChangeDesign,
}) => {
  return (
    <section
      aria-label="Personalização Visual da Nuvem"
      className="border border-slate-200 bg-white rounded-xl p-4"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* 1. Paleta de Cores */}
        <div>
          <label
            htmlFor="palette-select"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Paleta Editorial
          </label>
          <select
            id="palette-select"
            value={design.paletteId}
            onChange={(e) =>
              onChangeDesign({
                ...design,
                paletteId: e.target.value as PalettePresetId,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          >
            {PALETTE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* 2. Tipografia */}
        <div>
          <label
            htmlFor="font-select"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Família Tipográfica
          </label>
          <select
            id="font-select"
            value={design.fontPreset}
            onChange={(e) =>
              onChangeDesign({
                ...design,
                fontPreset: e.target.value as FontStylePreset,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          >
            <option value="display-sans">Bricolage Grotesque (Display)</option>
            <option value="editorial-serif">Fraunces (Editorial Serif)</option>
            <option value="body-clean">Plus Jakarta Sans (Corporativa)</option>
            <option value="mono-tech">JetBrains Mono (Analítica)</option>
          </select>
        </div>

        {/* 3. Geometria de Distribuição */}
        <div>
          <label
            htmlFor="geometry-select"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Geometria Espacial
          </label>
          <select
            id="geometry-select"
            value={design.layoutGeometry}
            onChange={(e) =>
              onChangeDesign({
                ...design,
                layoutGeometry: e.target.value as LayoutGeometry,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          >
            <option value="archimedean">Espiral Arquimediana</option>
            <option value="editorial-rows">Fluxo Editorial Alinhado</option>
            <option value="radial">Radial Concêntrico</option>
          </select>
        </div>

        {/* 4. Orientação & Ângulo */}
        <div>
          <label
            htmlFor="orientation-select"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Orientação das Palavras
          </label>
          <select
            id="orientation-select"
            value={design.orientation}
            onChange={(e) =>
              onChangeDesign({
                ...design,
                orientation: e.target.value as WordOrientation,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          >
            <option value="horizontal">100% Horizontal (Leitura Rápida)</option>
            <option value="orthogonal">Ortogonal (Horizontal + Vertical)</option>
            <option value="dynamic">Editorial Dinâmica (±12° e -90°)</option>
          </select>
        </div>

        {/* 5. Escala Matemática de Peso */}
        <div>
          <label
            htmlFor="scaling-select"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Curva de Destaque
          </label>
          <select
            id="scaling-select"
            value={design.scaling}
            onChange={(e) =>
              onChangeDesign({
                ...design,
                scaling: e.target.value as WeightScaling,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          >
            <option value="sqrt">Equilibrada (Raiz Quadrada)</option>
            <option value="linear">Foco nos Top Termos (Linear)</option>
            <option value="logarithmic">Uniforme (Logarítmica)</option>
          </select>
        </div>
      </div>

      {/* Second row: interactive toggles, weight metric & spacing */}
      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5">
          <div className="inline-flex items-center gap-2 text-xs text-slate-700">
            <label htmlFor="weight-metric-select" className="font-medium text-slate-700">
              Peso na nuvem:
            </label>
            <select
              id="weight-metric-select"
              value={design.weightMetric || "respondents"}
              onChange={(e) =>
                onChangeDesign({
                  ...design,
                  weightMetric: e.target.value as CloudWeightMetric,
                })
              }
              className="px-2 py-1 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-600"
            >
              <option value="respondents">Respondentes únicos</option>
              <option value="mentions">Menções totais</option>
            </select>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={design.colorByCategory}
              onChange={(e) =>
                onChangeDesign({
                  ...design,
                  colorByCategory: e.target.checked,
                })
              }
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
            />
            <span>Colorir por categoria estratégica</span>
          </label>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={design.showSynonymBadgeCount}
              onChange={(e) =>
                onChangeDesign({
                  ...design,
                  showSynonymBadgeCount: e.target.checked,
                })
              }
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
            />
            <span>Exibir indicador de sinônimos (+N) na nuvem</span>
          </label>
        </div>

        <div className="flex items-center gap-3">
          <label
            htmlFor="max-font-slider"
            className="text-xs text-slate-600 whitespace-nowrap"
          >
            Amplitude máxima:{" "}
            <span className="font-mono-tabular font-semibold text-slate-900">
              {design.maxFontSize}px
            </span>
          </label>
          <input
            id="max-font-slider"
            type="range"
            min={38}
            max={74}
            value={design.maxFontSize}
            onChange={(e) =>
              onChangeDesign({
                ...design,
                maxFontSize: Number(e.target.value),
              })
            }
            className="w-28 accent-indigo-600"
          />
        </div>
      </div>
    </section>
  );
};
