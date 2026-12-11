import React, { useEffect, useState } from "react";
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from "../firebase";
import { onAuthStateChanged, signInWithPopup, User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from "firebase/firestore";
import {
  formatAnalysisAsCompleteCsv,
  formatAnalysisAsMarkdown,
  sanitizeSavedAnalysisPayload,
  SavedAnalysisRecord,
  triggerFileDownload,
} from "../utils/analysisExport";
import { WordCluster } from "../utils/portugueseNlp";
import { AuthenticatedUser } from "./AuthGateScreen";
import {
  BookmarkCheck,
  Cloud,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Save,
  Trash2,
  X,
} from "lucide-react";

interface SavedAnalysesModalProps {
  isOpen: boolean;
  onClose: () => void;
  authToken: string | null;
  currentUser: AuthenticatedUser;
  currentAnalysis: {
    surveyQuestion: string;
    executiveSummary: string;
    analyticalReport: string;
    sourceLabel: string;
    totalWordsRaw: number;
    totalConnectorsRemoved: number;
    totalRespondents?: number;
    clusters: WordCluster[];
  };
  onLoadSavedAnalysis: (analysis: SavedAnalysisRecord) => void;
}

export const SavedAnalysesModal: React.FC<SavedAnalysesModalProps> = ({
  isOpen,
  onClose,
  authToken,
  currentUser,
  currentAnalysis,
  onLoadSavedAnalysis,
}) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(
    auth.currentUser
  );
  const [authReady, setAuthReady] = useState(false);

  const [savedList, setSavedList] = useState<SavedAnalysisRecord[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (isOpen) {
      const defaultTitle = currentAnalysis.sourceLabel
        ? `Análise: ${currentAnalysis.sourceLabel}`
        : `Pesquisa Intercept — ${new Date().toLocaleDateString("pt-BR")}`;
      setTitleInput(defaultTitle.slice(0, 120));
      setStatusMsg(null);
      setErrorMsg(null);
      loadAllSavedAnalyses();
    }
  }, [isOpen, authReady, firebaseUser?.uid]);

  const loadAllSavedAnalyses = async () => {
    setIsLoadingList(true);
    setErrorMsg(null);
    const mergedMap = new Map<string, SavedAnalysisRecord>();

    // 1. Fetch from server shared store (/api/saved-analyses)
    try {
      const res = await fetch("/api/saved-analyses", {
        credentials: "same-origin",
        headers: authToken
          ? { Authorization: `Bearer ${authToken}` }
          : undefined,
      });
      if (res.ok) {
        const data = await res.json();
        for (const item of data.analyses || []) {
          mergedMap.set(item.id, item as SavedAnalysisRecord);
        }
      }
    } catch {
      // Ignore server fetch error if offline
    }

    // 2. Fetch from Firebase Firestore (/savedAnalyses) when authenticated with Firebase Auth
    if (authReady && firebaseUser?.uid) {
      const pathForList = "savedAnalyses";
      try {
        const teamQuery = query(
          collection(db, pathForList),
          where("visibility", "==", "team"),
          limit(50)
        );
        const snap = await getDocs(teamQuery);
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const createdTs =
            d.createdAt instanceof Timestamp
              ? d.createdAt.toDate().toISOString()
              : String(d.createdAt || new Date().toISOString());
          const updatedTs =
            d.updatedAt instanceof Timestamp
              ? d.updatedAt.toDate().toISOString()
              : String(d.updatedAt || createdTs);

          mergedMap.set(docSnap.id, {
            id: docSnap.id,
            title: String(d.title || "Análise Salva"),
            surveyQuestion: String(d.surveyQuestion || ""),
            executiveSummary: String(d.executiveSummary || ""),
            analyticalReport: String(d.analyticalReport || ""),
            sourceLabel: String(d.sourceLabel || ""),
            totalWordsRaw: Number(d.totalWordsRaw) || 0,
            totalConnectorsRemoved: Number(d.totalConnectorsRemoved) || 0,
            ...(typeof d.totalRespondents === "number"
              ? { totalRespondents: d.totalRespondents }
              : {}),
            clusters: Array.isArray(d.clusters)
              ? (d.clusters as WordCluster[])
              : [],
            visibility: d.visibility === "private" ? "private" : "team",
            authorId: String(d.authorId || ""),
            authorName: String(d.authorName || "Analista Intercept"),
            createdAt: createdTs,
            updatedAt: updatedTs,
          });
        });
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.LIST, pathForList);
        } catch (structuredErr) {
          console.warn("Aviso ao listar Firestore:", structuredErr);
        }
      }
    }

    const sorted = Array.from(mergedMap.values()).sort((a, b) =>
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
    );
    setSavedList(sorted);
    setIsLoadingList(false);
  };

  const handleConnectGoogleFirestore = async () => {
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setStatusMsg(
        "Conectado ao Google Cloud Firestore! As análises salvas agora ficam persistidas permanentemente no banco de dados."
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Não foi possível abrir o login Google."
      );
    }
  };

  const handleSaveCurrentAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const effectiveAuthorId = firebaseUser?.uid || currentUser.id;
      const effectiveAuthorName =
        currentUser.name || firebaseUser?.displayName || "Analista Intercept";

      const sanitized = sanitizeSavedAnalysisPayload({
        id: `analysis_${Date.now()}`,
        title: titleInput,
        surveyQuestion: currentAnalysis.surveyQuestion,
        executiveSummary: currentAnalysis.executiveSummary,
        analyticalReport: currentAnalysis.analyticalReport,
        sourceLabel: currentAnalysis.sourceLabel,
        totalWordsRaw: currentAnalysis.totalWordsRaw,
        totalConnectorsRemoved: currentAnalysis.totalConnectorsRemoved,
        totalRespondents: currentAnalysis.totalRespondents,
        clusters: currentAnalysis.clusters,
        visibility: "team",
        authorId: effectiveAuthorId,
        authorName: effectiveAuthorName,
      });

      // 1. Save to server shared library so all login/password team users see it immediately
      const serverSaveRes = await fetch("/api/saved-analyses", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(sanitized),
      });
      if (!serverSaveRes.ok) {
        const errBody = await serverSaveRes.json().catch(() => ({}));
        throw new Error(
          (errBody as { error?: string }).error ||
            "Não foi possível salvar a análise no servidor."
        );
      }

      // 2. Also persist in Firebase Firestore when Firebase Auth is active
      if (firebaseUser?.uid) {
        const pathForWrite = `savedAnalyses/${sanitized.id}`;
        try {
          await setDoc(doc(db, "savedAnalyses", sanitized.id), {
            title: sanitized.title,
            surveyQuestion: sanitized.surveyQuestion,
            executiveSummary: sanitized.executiveSummary,
            analyticalReport: sanitized.analyticalReport,
            sourceLabel: sanitized.sourceLabel,
            totalWordsRaw: sanitized.totalWordsRaw,
            totalConnectorsRemoved: sanitized.totalConnectorsRemoved,
            ...(typeof sanitized.totalRespondents === "number"
              ? { totalRespondents: sanitized.totalRespondents }
              : {}),
            clusters: sanitized.clusters,
            visibility: sanitized.visibility,
            authorId: firebaseUser.uid,
            authorName: sanitized.authorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, pathForWrite);
        }
      }

      setStatusMsg(
        firebaseUser?.uid
          ? `Análise "${sanitized.title}" salva no Firestore e compartilhada com toda a equipe!`
          : `Análise "${sanitized.title}" salva e compartilhada com os usuários da aplicação!`
      );
      await loadAllSavedAnalyses();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao salvar análise."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSavedAnalysis = async (item: SavedAnalysisRecord) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const delRes = await fetch(`/api/saved-analyses/${item.id}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers: authToken
          ? { Authorization: `Bearer ${authToken}` }
          : undefined,
      });
      if (!delRes.ok && delRes.status !== 404) {
        const errBody = await delRes.json().catch(() => ({}));
        throw new Error(
          (errBody as { error?: string }).error ||
            "Sem permissão para excluir esta análise."
        );
      }

      if (firebaseUser?.uid && item.authorId === firebaseUser.uid) {
        const pathForDelete = `savedAnalyses/${item.id}`;
        try {
          await deleteDoc(doc(db, "savedAnalyses", item.id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, pathForDelete);
        }
      }

      setStatusMsg(`Análise "${item.title}" removida.`);
      await loadAllSavedAnalyses();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao remover análise."
      );
    }
  };

  if (!isOpen) return null;

  const handleExportCurrentMarkdown = () => {
    const md = formatAnalysisAsMarkdown({
      title: titleInput || "Relatório Analítico Intercept Brasil",
      surveyQuestion: currentAnalysis.surveyQuestion,
      executiveSummary: currentAnalysis.executiveSummary,
      analyticalReport: currentAnalysis.analyticalReport,
      sourceLabel: currentAnalysis.sourceLabel,
      authorName: currentUser.name,
      clusters: currentAnalysis.clusters,
    });
    triggerFileDownload(
      `relatorio-intercept-${Date.now()}.md`,
      md,
      "text/markdown;charset=utf-8"
    );
  };

  const handleExportCurrentCsv = () => {
    const csv = formatAnalysisAsCompleteCsv({
      title: titleInput || "Relatório Analítico Intercept Brasil",
      surveyQuestion: currentAnalysis.surveyQuestion,
      clusters: currentAnalysis.clusters,
    });
    triggerFileDownload(
      `analise-completa-intercept-${Date.now()}.csv`,
      csv,
      "text/csv;charset=utf-8"
    );
  };

  const handleExportCurrentJson = () => {
    const jsonStr = JSON.stringify(
      {
        title: titleInput || "Relatório Analítico Intercept Brasil",
        exportedAt: new Date().toISOString(),
        authorName: currentUser.name,
        ...currentAnalysis,
      },
      null,
      2
    );
    triggerFileDownload(
      `analise-intercept-${Date.now()}.json`,
      jsonStr,
      "application/json;charset=utf-8"
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="saved-analyses-title"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full p-6 space-y-6 shadow-xl my-8 max-h-[90vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
              <BookmarkCheck className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="saved-analyses-title"
                className="text-lg font-bold text-slate-900 font-display"
              >
                Salvar, Consultar & Exportar Análises da Equipe
              </h2>
              <p className="text-xs text-slate-500">
                Exporte o relatório completo ou salve a análise no app para ser consultada por outros usuários
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de análises salvas"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
            {errorMsg}
          </div>
        )}

        {statusMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            {statusMsg}
          </div>
        )}

        {/* Section 1: Export Current Analysis Results */}
        <div className="border border-slate-200 bg-slate-50/70 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Download className="w-4 h-4 text-indigo-600" />
                Exportar Resultado Completo da Análise Atual
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Inclui a pergunta de contexto, relatório analítico fluido, termos da nuvem, sinônimos e explicações por termo
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleExportCurrentMarkdown}
              className="flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-900 transition-colors"
            >
              <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
              Baixar Relatório Editorial (.MD)
            </button>

            <button
              type="button"
              onClick={handleExportCurrentCsv}
              className="flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-900 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
              Baixar Planilha Completa (.CSV)
            </button>

            <button
              type="button"
              onClick={handleExportCurrentJson}
              className="flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <Download className="w-4 h-4 text-slate-600 shrink-0" />
              Baixar Pacote Completo (.JSON)
            </button>
          </div>
        </div>

        {/* Section 2: Save Current Analysis to the Shared App Library */}
        <form
          onSubmit={handleSaveCurrentAnalysis}
          className="border border-indigo-200 bg-indigo-50/40 rounded-xl p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                <Save className="w-4 h-4 text-indigo-600" />
                Salvar Análise Atual no App (Compartilhada com Outros Usuários)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Qualquer analista autenticado poderá abrir esta Word Cloud e seu relatório analítico diretamente no estúdio.
              </p>
            </div>

            {!firebaseUser ? (
              <button
                type="button"
                onClick={handleConnectGoogleFirestore}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-indigo-800 bg-white border border-indigo-200 rounded-lg hover:bg-indigo-100 transition-colors shrink-0"
              >
                <Cloud className="w-3.5 h-3.5 text-indigo-600" />
                Ativar Persistência Cloud (Google Firebase)
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md shrink-0">
                <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                Firestore Cloud Conectado
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <input
              type="text"
              required
              maxLength={160}
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Título para identificar esta análise (ex: Pesquisa Leitores — Q1 Prioridades)..."
              className="flex-1 px-3 py-2 text-xs text-slate-900 bg-white border border-indigo-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              {isSaving ? "Salvando..." : "Salvar na Biblioteca do App"}
            </button>
          </div>
        </form>

        {/* Section 3: Shared Library of Saved Analyses */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-indigo-600" />
              Biblioteca de Análises Salvas para Consulta ({savedList.length})
            </h3>
            {isLoadingList && (
              <span className="text-xs text-slate-400">Carregando...</span>
            )}
          </div>

          {savedList.length === 0 ? (
            <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              Nenhuma análise salva ainda. Clique em{" "}
              <strong>“Salvar na Biblioteca do App”</strong> acima para gravar a
              primeira análise compartilhada da equipe.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 bg-white">
              {savedList.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {item.title}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                        {item.clusters.length} termos na nuvem
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Salvo por <strong>{item.authorName}</strong> em{" "}
                        {new Date(item.updatedAt).toLocaleString("pt-BR")}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 font-medium line-clamp-1">
                      Pergunta: “{item.surveyQuestion}”
                    </p>
                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                      {item.executiveSummary}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadSavedAnalysis(item);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Abrir no Estúdio
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const md = formatAnalysisAsMarkdown(item);
                        triggerFileDownload(
                          `${item.id}.md`,
                          md,
                          "text/markdown;charset=utf-8"
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      .MD
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const csv = formatAnalysisAsCompleteCsv(item);
                        triggerFileDownload(
                          `${item.id}.csv`,
                          csv,
                          "text/csv;charset=utf-8"
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      .CSV
                    </button>

                    {(currentUser.role === "admin" ||
                      item.authorId === currentUser.id ||
                      item.authorId === firebaseUser?.uid) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedAnalysis(item)}
                        title="Excluir análise salva"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
