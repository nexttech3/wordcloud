import React, { useRef, useState } from "react";
import {
  AnalysisConfig,
  parseSurveyCsvOrText,
  UploadedCsvFile,
} from "../utils/portugueseNlp";
import {
  DEFAULT_INTERCEPT_SYSTEM_PROMPT,
  SAMPLE_CORPORA,
} from "../utils/sampleCorpora";
import {
  BrainCircuit,
  FileSpreadsheet,
  FileText,
  Plus,
  RotateCcw,
  Terminal,
  Trash2,
  Upload,
} from "lucide-react";

interface CorpusInputPanelProps {
  text: string;
  onChangeText: (newText: string) => void;
  uploadedCsv: UploadedCsvFile | null;
  onChangeUploadedCsv: (csv: UploadedCsvFile | null) => void;
  config: AnalysisConfig;
  onChangeConfig: (newConfig: AnalysisConfig) => void;
  onRunDeepAiAnalysis: () => void;
  isLoadingAi: boolean;
  removedConnectorsTop: { word: string; count: number }[];
  totalConnectorsRemoved: number;
}

export const CorpusInputPanel: React.FC<CorpusInputPanelProps> = ({
  text,
  onChangeText,
  uploadedCsv,
  onChangeUploadedCsv,
  config,
  onChangeConfig,
  onRunDeepAiAnalysis,
  isLoadingAi,
  removedConnectorsTop,
  totalConnectorsRemoved,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [newStopwordInput, setNewStopwordInput] = useState("");

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target?.result;
      if (typeof content === "string") {
        const isCsv = file.name.toLowerCase().endsWith(".csv");
        const parsed = parseSurveyCsvOrText(content, file.name);

        if (isCsv) {
          onChangeUploadedCsv({
            fileName: file.name,
            rawCsvContent: content,
            extractedResponsesText: parsed.responsesText,
            detectedQuestion: parsed.detectedQuestion,
            rowCount: parsed.importedRowCount,
            sizeBytes: file.size,
          });
          onChangeConfig({
            ...config,
            surveyQuestion: parsed.detectedQuestion || config.surveyQuestion,
            // Automatically switch to Antigravity Sandbox + Python CSV mode when a CSV is uploaded
            executionMode: "antigravity-sandbox",
          });
        } else {
          onChangeUploadedCsv(null);
          onChangeText(parsed.responsesText);
          if (parsed.detectedQuestion) {
            onChangeConfig({
              ...config,
              surveyQuestion: parsed.detectedQuestion,
            });
          }
        }
      }
    };
    reader.readAsText(file, "UTF-8");
    e.target.value = "";
  };

  const handleRemoveCsv = () => {
    onChangeUploadedCsv(null);
  };

  const handleAddStopword = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newStopwordInput
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (cleaned.length === 0) return;

    const merged = Array.from(new Set([...config.customStopwords, ...cleaned]));
    onChangeConfig({
      ...config,
      customStopwords: merged,
    });
    setNewStopwordInput("");
  };

  const handleRemoveCustomStopword = (wordToRemove: string) => {
    onChangeConfig({
      ...config,
      customStopwords: config.customStopwords.filter((w) => w !== wordToRemove),
    });
  };

  const hasDataToAnalyze = Boolean(
    uploadedCsv?.rawCsvContent.trim() || text.trim()
  );

  return (
    <aside
      id="analise"
      aria-label="Contexto da Pesquisa, Pergunta Geradora e Fonte de Dados"
      className="space-y-5"
    >
      {/* Card 1: Contextualização (System Prompt & Pergunta da Pesquisa Intercept Brasil) */}
      <div className="border border-slate-200 bg-white rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Contextualização da Pesquisa
            </h2>
            <p className="text-xs text-slate-500">
              System Prompt e pergunta aberta que deu origem às respostas dos leitores
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onChangeConfig({
                ...config,
                systemPrompt: DEFAULT_INTERCEPT_SYSTEM_PROMPT,
              })
            }
            className="text-xs text-indigo-600 hover:underline font-medium shrink-0"
          >
            Padrão Intercept
          </button>
        </div>

        {/* System Prompt */}
        <div>
          <label
            htmlFor="system-prompt-textarea"
            className="block text-xs font-semibold text-slate-800 mb-1.5"
          >
            System Prompt (Papel & Diretriz Editorial)
          </label>
          <textarea
            id="system-prompt-textarea"
            rows={4}
            value={config.systemPrompt}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                systemPrompt: e.target.value,
              })
            }
            placeholder="Descreva o contexto da organização, o perfil dos respondentes e como o modelo deve interpretar e aglutinar os termos..."
            className="w-full p-2.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 leading-relaxed resize-y"
          />
        </div>

        {/* Survey Question that originated the responses */}
        <div>
          <label
            htmlFor="survey-question-input"
            className="block text-xs font-semibold text-slate-800 mb-1.5"
          >
            Pergunta Geradora da Pesquisa (Questão Aberta)
          </label>
          <textarea
            id="survey-question-input"
            rows={2}
            value={config.surveyQuestion}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                surveyQuestion: e.target.value,
              })
            }
            placeholder="Ex: Quais temas ou investigações você considera mais urgentes para o Intercept Brasil priorizar?"
            className="w-full p-2.5 text-xs text-slate-900 font-medium bg-indigo-50/40 border border-indigo-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 leading-relaxed resize-y"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            {uploadedCsv?.detectedQuestion
              ? "Pergunta extraída automaticamente do cabeçalho (1ª linha) do arquivo .CSV."
              : "O modelo usa esta pergunta para ignorar palavras que apenas repetem o enunciado."}
          </p>
        </div>

        {/* Execution Engine Mode Selector */}
        <div className="pt-2 border-t border-slate-100">
          <label
            htmlFor="execution-mode-select"
            className="block text-xs font-semibold text-slate-800 mb-1.5"
          >
            Arquitetura de Processamento
          </label>
          <select
            id="execution-mode-select"
            value={config.executionMode}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                executionMode: e.target
                  .value as AnalysisConfig["executionMode"],
              })
            }
            className="w-full px-2.5 py-2 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          >
            <option value="antigravity-sandbox">
              2 Agentes em Paralelo: Sandbox Python (CSV/JSON) + Reflexão High Thinking
            </option>
            <option value="interactions-2step">
              2 Agentes em Paralelo: Code Execution (Python/JSON) + Reflexão High Thinking
            </option>
          </select>
        </div>
      </div>

      {/* Card 2: Data Source (Direct CSV Attachment OR Manual Paste) */}
      <div className="border border-slate-200 bg-white rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {uploadedCsv
                ? "Arquivo .CSV Anexado"
                : "Respostas Abertas dos Leitores"}
            </h2>
            <p className="text-xs text-slate-500">
              {uploadedCsv
                ? "O arquivo CSV original será processado diretamente (sem usar caixa de texto)"
                : "Envie um arquivo .CSV único (pergunta + respostas) ou cole o texto abaixo"}
            </p>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,.md"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploadedCsv ? "Trocar .CSV" : "Enviar .CSV"}
            </button>
          </div>
        </div>

        {uploadedCsv ? (
          /* Attached CSV Dedicated View (Replaces the manual textarea so there is zero confusion) */
          <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-slate-900 break-all">
                    {uploadedCsv.fileName}
                  </div>
                  <div className="text-[11px] text-slate-600 font-mono-tabular mt-0.5">
                    {uploadedCsv.rowCount.toLocaleString("pt-BR")} respostas detectadas ·{" "}
                    {Math.max(1, Math.round(uploadedCsv.sizeBytes / 1024))} KB
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRemoveCsv}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover CSV
              </button>
            </div>

            <div className="text-xs text-emerald-950 bg-white/90 border border-emerald-200/80 rounded-lg p-2.5 leading-relaxed space-y-1.5">
              <div>
                <strong>1ª Linha do CSV (Header / Pergunta de Contexto):</strong>{" "}
                <span className="font-medium text-indigo-950">
                  “{uploadedCsv.detectedQuestion || config.surveyQuestion}”
                </span>
              </div>
              <div className="text-[11px] text-emerald-900">
                <strong>2ª Linha em diante ({uploadedCsv.rowCount.toLocaleString("pt-BR")} linhas):</strong>{" "}
                Processadas como respostas dos leitores diretamente em{" "}
                <code className="font-mono-tabular text-emerald-800">
                  /workspace/data/pesquisa_intercept.csv
                </code>
                .
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-[11px] font-semibold text-slate-600">
                Amostra bruta do arquivo CSV anexado (1ª linha = pergunta, demais = respostas):
              </span>
              <pre className="text-[11px] font-mono-tabular text-slate-700 bg-white border border-slate-200 rounded-lg p-2.5 overflow-x-auto max-h-28 leading-relaxed">
                {uploadedCsv.rawCsvContent
                  .split(/\r?\n/)
                  .filter(Boolean)
                  .slice(0, 4)
                  .join("\n")}
              </pre>
            </div>
          </div>
        ) : (
          /* Manual Paste & Demo Samples View (Shown only when no CSV file is attached) */
          <>
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700">
                Ou teste com recortes de demonstração (Intercept Brasil):
              </span>
              <div className="grid grid-cols-1 gap-1.5">
                {SAMPLE_CORPORA.map((sample) => {
                  const isCurrent = text.trim() === sample.text.trim();
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => {
                        onChangeUploadedCsv(null);
                        onChangeText(sample.text);
                        onChangeConfig({
                          ...config,
                          surveyQuestion: sample.surveyQuestion,
                        });
                      }}
                      className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 ${
                        isCurrent
                          ? "bg-indigo-50/70 border-indigo-300 text-indigo-950 font-medium"
                          : "bg-slate-50/70 border-slate-200/80 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <FileText className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                        <span className="truncate">{sample.title}</span>
                      </span>
                      <span className="font-mono-tabular text-slate-500 shrink-0">
                        {sample.wordCountLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="corpus-textarea"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Colagem Manual de Respostas (usado apenas quando não há CSV anexado)
              </label>
              <textarea
                id="corpus-textarea"
                rows={6}
                value={text}
                onChange={(e) => onChangeText(e.target.value)}
                placeholder="Cole aqui as respostas abertas dos leitores ou clique em 'Enviar .CSV' acima..."
                className="w-full p-3 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 leading-relaxed resize-y"
              />
              <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                <span className="font-mono-tabular">
                  {text.trim()
                    ? text.trim().split(/\s+/).length.toLocaleString("pt-BR")
                    : 0}{" "}
                  palavras brutas · {text.length.toLocaleString("pt-BR")} caracteres
                </span>
                <button
                  type="button"
                  onClick={() => onChangeText("")}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900"
                >
                  <RotateCcw className="w-3 h-3" />
                  Limpar texto
                </button>
              </div>
            </div>
          </>
        )}

        {/* Primary Action Button */}
        <button
          type="button"
          onClick={onRunDeepAiAnalysis}
          disabled={isLoadingAi || !hasDataToAnalyze}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap"
        >
          {config.executionMode === "antigravity-sandbox" ? (
            <Terminal className="w-4 h-4" />
          ) : (
            <BrainCircuit className="w-4 h-4" />
          )}
          {isLoadingAi
            ? "Executando 2 Agentes em Paralelo..."
            : uploadedCsv
              ? `Analisar CSV com 2 Agentes (${uploadedCsv.fileName})`
              : config.executionMode === "antigravity-sandbox"
                ? "Executar 2 Agentes (Sandbox Python + High Thinking)"
                : "Executar 2 Agentes (Code Execution + High Thinking)"}
        </button>
      </div>

      {/* Card 3: Connector Filtering & Thresholds */}
      <div className="border border-slate-200 bg-white rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Higienização de Conectores & Limites
          </h3>
          <p className="text-xs text-slate-500">
            Remoção automática de preposições, artigos e muletas conversacionais
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="max-clusters-input"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Máx. Conceitos na Nuvem
            </label>
            <input
              id="max-clusters-input"
              type="number"
              min={10}
              max={60}
              value={config.maxClusters}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  maxClusters: Math.max(
                    10,
                    Math.min(60, Number(e.target.value) || 26)
                  ),
                })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="min-freq-input"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Frequência Mínima (Pré-contagem)
            </label>
            <input
              id="min-freq-input"
              type="number"
              min={1}
              max={20}
              value={config.minFrequency}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  minFrequency: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        {/* Custom Connectors / Stopwords Filter */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">
              Conectores Removidos Automaticamente
            </span>
            <span className="font-mono-tabular text-slate-500">
              {totalConnectorsRemoved} ocorrências filtradas
            </span>
          </div>

          {removedConnectorsTop.length > 0 && (
            <p className="text-xs text-slate-500 leading-relaxed font-mono-tabular">
              Principais descartados:{" "}
              {removedConnectorsTop
                .slice(0, 10)
                .map((c) => `${c.word} (${c.count})`)
                .join(" · ")}
            </p>
          )}

          <form onSubmit={handleAddStopword} className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newStopwordInput}
              onChange={(e) => setNewStopwordInput(e.target.value)}
              placeholder="Bloquear termo específico (ex: intercept, brasil)..."
              aria-label="Adicionar conector ou palavra para bloquear"
              className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Bloquear
            </button>
          </form>

          {config.customStopwords.length > 0 && (
            <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-medium text-slate-700">Bloqueados:</span>
              {config.customStopwords.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => handleRemoveCustomStopword(word)}
                  aria-label={`Remover bloqueio da palavra ${word}`}
                  className="underline decoration-slate-300 hover:text-red-600"
                >
                  {word} (×)
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
