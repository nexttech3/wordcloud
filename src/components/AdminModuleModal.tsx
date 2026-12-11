import React, { useEffect, useState } from "react";
import { AuthenticatedUser } from "./AuthGateScreen";
import {
  CheckCircle2,
  KeyRound,
  Plus,
  Shield,
  ShieldCheck,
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

interface SecurityStatusInfo {
  robotsTxtBlocked: boolean;
  xRobotsTagNoIndex: boolean;
  metaRobotsNoIndex: boolean;
  hasEnvAdminConfigured: boolean;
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

  const fetchAdminData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/users", {
        credentials: "same-origin",
        headers: authToken
          ? { Authorization: `Bearer ${authToken}` }
          : undefined,
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Erro ao carregar dados de administração.");
      }
      setUsers(data.users || []);
      setSecurityStatus(data.securityStatus || null);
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
      fetchAdminData();
    }
  }, [isOpen]);

  if (!isOpen) return null;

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
                Gerenciamento de acessos (login/senha) da equipe Intercept Brasil e bloqueio de indexação no Google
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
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
