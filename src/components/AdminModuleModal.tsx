import React, { useEffect, useState } from "react";
import { AuthenticatedUser } from "./AuthGateScreen";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";

interface AdminModuleModalProps {
  isOpen: boolean;
  onClose: () => void;
  authToken: string | null;
  currentUser: AuthenticatedUser;
}

interface StorageStatusInfo {
  backend: "firestore" | "sqlite";
  projectId?: string;
  databaseId?: string;
  isCloudRun: boolean;
}

interface SecurityStatusInfo {
  robotsTxtBlocked: boolean;
  xRobotsTagNoIndex: boolean;
  metaRobotsNoIndex: boolean;
  hasEnvAdminConfigured: boolean;
  storageStatus?: StorageStatusInfo;
}

interface GeminiConfigStatus {
  configured: boolean;
  source: "admin-ui" | "env" | "none";
  maskedKey: string | null;
  updatedAt: string | null;
  envConfigured: boolean;
}

export const AdminModuleModal: React.FC<AdminModuleModalProps> = ({
  isOpen,
  onClose,
  authToken,
  currentUser,
}) => {
  const [users, setUsers] = useState<AuthenticatedUser[]>([]);
  const [securityStatus, setSecurityStatus] =
    useState<SecurityStatusInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // New user form state
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "analyst">("analyst");
  const [isCreating, setIsCreating] = useState(false);

  // Password reset state
  const [editingPasswordUserId, setEditingPasswordUserId] = useState<
    string | null
  >(null);
  const [updatedPassword, setUpdatedPassword] = useState("");

  // Gemini API config state
  const [geminiConfig, setGeminiConfig] = useState<GeminiConfigStatus | null>(
    null
  );
  const [geminiKeyInput, setGeminiKeyInput] = useState("");
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [isSavingGemini, setIsSavingGemini] = useState(false);
  const [isTestingGemini, setIsTestingGemini] = useState(false);
  const [geminiTestResult, setGeminiTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const fetchAdminData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const headers = authToken
        ? { Authorization: `Bearer ${authToken}` }
        : undefined;
      const [usersRes, geminiRes] = await Promise.all([
        fetch("/api/admin/users", {
          credentials: "same-origin",
          headers,
        }),
        fetch("/api/admin/gemini-config", {
          credentials: "same-origin",
          headers,
        }),
      ]);
      const data = await usersRes.json();
      if (!usersRes.ok || data.error) {
        throw new Error(data.error || "Erro ao carregar dados de administração.");
      }
      setUsers(data.users || []);
      setSecurityStatus(data.securityStatus || null);

      if (geminiRes.ok) {
        const gData = (await geminiRes.json()) as GeminiConfigStatus;
        setGeminiConfig(gData);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Erro ao carregar painel admin."
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setGeminiTestResult(null);
      fetchAdminData();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSaveGeminiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setGeminiTestResult(null);
    setIsSavingGemini(true);
    try {
      const res = await fetch("/api/admin/gemini-config", {
        method: "PUT",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ apiKey: geminiKeyInput }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Erro ao salvar chave Gemini.");
      }
      setGeminiConfig(data as GeminiConfigStatus);
      setGeminiKeyInput("");
      setShowGeminiKey(false);
      setSuccessMsg(
        `Chave da API Gemini salva no servidor (${data.maskedKey || "configurada"}).`
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar chave Gemini."
      );
    } finally {
      setIsSavingGemini(false);
    }
  };

  const handleTestGeminiKey = async () => {
    setError(null);
    setSuccessMsg(null);
    setGeminiTestResult(null);
    setIsTestingGemini(true);
    try {
      const res = await fetch("/api/admin/gemini-config/test", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          apiKey: geminiKeyInput.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Falha ao validar chave Gemini.");
      }
      setGeminiTestResult({
        ok: true,
        message: data.message || "Conexão com a API Gemini validada.",
      });
    } catch (err: unknown) {
      setGeminiTestResult({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : "Erro ao testar conexão com a API Gemini.",
      });
    } finally {
      setIsTestingGemini(false);
    }
  };

  const handleClearGeminiKey = async () => {
    setError(null);
    setSuccessMsg(null);
    setGeminiTestResult(null);
    setIsSavingGemini(true);
    try {
      const res = await fetch("/api/admin/gemini-config", {
        method: "DELETE",
        credentials: "same-origin",
        headers: authToken
          ? { Authorization: `Bearer ${authToken}` }
          : undefined,
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Erro ao remover chave Gemini.");
      }
      setGeminiConfig(data as GeminiConfigStatus);
      setSuccessMsg(
        data.envConfigured
          ? "Chave do painel removida. Voltando a usar GEMINI_API_KEY do ambiente."
          : "Chave da API Gemini removida do servidor."
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Erro ao remover chave Gemini."
      );
    } finally {
      setIsSavingGemini(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setIsCreating(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim(),
          password: newPassword,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Falha ao criar usuário.");
      }
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setNewRole("analyst");
      setSuccessMsg(`Usuário ${data.user.email} criado com sucesso.`);
      await fetchAdminData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao criar usuário.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleUpdatePassword = async (userId: string) => {
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}/password`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ newPassword: updatedPassword }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Erro ao alterar senha.");
      }
      setEditingPasswordUserId(null);
      setUpdatedPassword("");
      setSuccessMsg("Senha atualizada e criptografada com sucesso.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao alterar senha.");
    }
  };

  const handleDeleteUser = async (userId: string, emailLabel: string) => {
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers: authToken
          ? { Authorization: `Bearer ${authToken}` }
          : undefined,
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Erro ao remover usuário.");
      }
      setSuccessMsg(`Acesso de ${emailLabel} revogado.`);
      await fetchAdminData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao remover usuário.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full p-6 space-y-6 shadow-xl my-8 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="admin-modal-title"
                className="text-lg font-bold text-slate-900 font-display"
              >
                Módulo de Administração & Segurança de Publicação
              </h2>
              <p className="text-xs text-slate-500">
                Gerenciamento de acessos (login/senha) da equipe, persistência em nuvem e bloqueio de indexação
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Módulo de Administração"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Section 0: Gemini API Key Configuration */}
        <form
          onSubmit={handleSaveGeminiKey}
          className="border border-indigo-200 bg-indigo-50/40 rounded-xl p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                Configuração da API Gemini (GEMINI_API_KEY)
              </h3>
              <p className="text-[11px] text-slate-600 mt-0.5">
                A chave fica salva apenas no banco do servidor (Firestore ou SQLite, nunca exposta ao navegador).
              </p>
            </div>

            {geminiConfig?.source === "admin-ui" ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md font-mono-tabular">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Ativa via Painel Admin ({geminiConfig.maskedKey})
              </span>
            ) : geminiConfig?.source === "env" ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-800 bg-white border border-indigo-200 px-2.5 py-1 rounded-md font-mono-tabular">
                <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" />
                Ativa via Variável de Ambiente ({geminiConfig.maskedKey})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md">
                Não configurada
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <input
                type={showGeminiKey ? "text" : "password"}
                value={geminiKeyInput}
                onChange={(e) => setGeminiKeyInput(e.target.value)}
                autoComplete="off"
                placeholder={
                  geminiConfig?.configured
                    ? "Cole uma nova chave AIza... para substituir a atual"
                    : "Cole sua chave da Gemini API (AIza...)"
                }
                aria-label="Chave da API Gemini"
                className="w-full pl-3 pr-9 py-2 text-xs font-mono-tabular text-slate-900 bg-white border border-indigo-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <button
                type="button"
                onClick={() => setShowGeminiKey((prev) => !prev)}
                aria-label={showGeminiKey ? "Ocultar chave" : "Mostrar chave"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showGeminiKey ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="submit"
                disabled={isSavingGemini || geminiKeyInput.trim().length < 10}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {isSavingGemini ? "Salvando..." : "Salvar Chave Gemini"}
              </button>

              <button
                type="button"
                onClick={handleTestGeminiKey}
                disabled={
                  isTestingGemini ||
                  (!geminiKeyInput.trim() && !geminiConfig?.configured)
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-800 bg-white border border-indigo-200 hover:bg-indigo-100 disabled:opacity-50 rounded-lg transition-colors"
              >
                {isTestingGemini ? "Testando..." : "Testar Conexão"}
              </button>

              {geminiConfig?.source === "admin-ui" && (
                <button
                  type="button"
                  onClick={handleClearGeminiKey}
                  disabled={isSavingGemini}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remover Chave
                </button>
              )}
            </div>
          </div>

          {geminiTestResult && (
            <div
              className={`p-2.5 rounded-lg text-xs border ${
                geminiTestResult.ok
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-red-50 border-red-200 text-red-900"
              }`}
            >
              {geminiTestResult.message}
            </div>
          )}
        </form>

        {/* Section 1: Search Engine Anti-Indexing & Production Secrets Status */}
        <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              Blindagem Anti-Indexação (Googlebot & Buscadores)
            </h3>
            <a
              href="/robots.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-emerald-800 underline hover:text-emerald-950"
            >
              Inspecionar /robots.txt
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="bg-white border border-emerald-200/80 rounded-lg p-3">
              <div className="font-semibold text-slate-900">/robots.txt</div>
              <div className="text-[11px] text-slate-600 mt-0.5 font-mono-tabular">
                User-agent: * / Disallow: / (Googlebot bloqueado)
              </div>
            </div>
            <div className="bg-white border border-emerald-200/80 rounded-lg p-3">
              <div className="font-semibold text-slate-900">Header HTTP X-Robots-Tag</div>
              <div className="text-[11px] text-slate-600 mt-0.5 font-mono-tabular">
                noindex, nofollow, noarchive, nosnippet
              </div>
            </div>
            <div className="bg-white border border-emerald-200/80 rounded-lg p-3">
              <div className="font-semibold text-slate-900">Credencial Master (Secrets)</div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                {securityStatus?.hasEnvAdminConfigured
                  ? "ADMIN_PASSWORD ativa via Settings > Secrets"
                  : "Usando senha definida no 1º acesso (configure ADMIN_PASSWORD em Secrets para fixar)"}
              </div>
            </div>
            <div className="bg-white border border-emerald-200/80 rounded-lg p-3">
              <div className="font-semibold text-slate-900">Persistência de Dados</div>
              <div className="text-[11px] mt-0.5">
                {securityStatus?.storageStatus?.backend === "firestore" ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                    Google Cloud Firestore — Pronto para Cloud Run
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-medium text-amber-800">
                    SQLite Local — Fallback
                    {securityStatus?.storageStatus?.isCloudRun
                      ? " (configure roles/datastore.user para Firestore)"
                      : ""}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Active Users List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              Contas Autorizadas ({users.length})
            </h3>
            {isLoading && (
              <span className="text-xs text-slate-400">Atualizando...</span>
            )}
          </div>

          <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 bg-white">
            {users.map((u) => (
              <div
                key={u.id}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {u.name}
                    </span>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${
                        u.role === "admin"
                          ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      {u.role === "admin" ? "Administrador" : "Analista"}
                    </span>
                    {u.id === currentUser.id && (
                      <span className="text-[11px] text-emerald-700 font-medium">
                        (Você)
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                    {u.email}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {u.source !== "env" && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPasswordUserId(
                          editingPasswordUserId === u.id ? null : u.id
                        );
                        setUpdatedPassword("");
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Trocar Senha
                    </button>
                  )}

                  {u.id !== currentUser.id &&
                    u.id !== "admin-env" &&
                    u.id !== "admin-primary" && (
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u.id, u.email)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Revogar
                      </button>
                    )}
                </div>

                {editingPasswordUserId === u.id && (
                  <div className="w-full sm:col-span-2 pt-2 border-t border-slate-100 flex items-center gap-2">
                    <input
                      type="password"
                      minLength={8}
                      value={updatedPassword}
                      onChange={(e) => setUpdatedPassword(e.target.value)}
                      placeholder="Nova senha (mín. 8 caracteres)..."
                      className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdatePassword(u.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
                    >
                      Salvar Senha
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Section 3: Add New Team User Form */}
        <form
          onSubmit={handleCreateUser}
          className="border border-slate-200 bg-slate-50/70 rounded-xl p-4 space-y-3"
        >
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-indigo-600" />
            Adicionar Novo Usuário (Equipe Intercept Brasil)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="new-user-name"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Nome Completo
              </label>
              <input
                id="new-user-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex: Maria Silva"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="new-user-email"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                E-mail de Login
              </label>
              <input
                id="new-user-email"
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="maria@tibinvestiga.com.br"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="new-user-password"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Senha Inicial (mín. 8 caracteres)
              </label>
              <input
                id="new-user-password"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="new-user-role"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Perfil de Permissão
              </label>
              <select
                id="new-user-role"
                value={newRole}
                onChange={(e) =>
                  setNewRole(e.target.value as "admin" | "analyst")
                }
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="analyst">Analista (Uso do Estúdio e CSV)</option>
                <option value="admin">
                  Administrador (Gerencia Usuários e Estúdio)
                </option>
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              {isCreating ? "Cadastrando..." : "Criar Conta com Login e Senha"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
