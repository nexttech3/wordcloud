import React, { useState } from "react";
import { KeyRound, Lock, ShieldAlert, ShieldCheck, UserPlus } from "lucide-react";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "analyst";
  createdAt: string;
  source: "env" | "claimed" | "team";
}

interface AuthGateScreenProps {
  requiresSetup: boolean;
  defaultAdminEmailHint: string;
  onAuthenticated: (token: string, user: AuthenticatedUser) => void;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  requiresSetup,
  defaultAdminEmailHint,
  onAuthenticated,
}) => {
  const [email, setEmail] = useState(
    requiresSetup ? defaultAdminEmailHint : ""
  );
  const [name, setName] = useState("Administrador Intercept Brasil");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (requiresSetup) {
      if (password.length < 8) {
        setError("A senha do administrador deve ter pelo menos 8 caracteres.");
        return;
      }
      if (password !== confirmPassword) {
        setError("A confirmação de senha não confere.");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const endpoint = requiresSetup
        ? "/api/auth/setup-admin"
        : "/api/auth/login";
      const payload = requiresSetup
        ? { email: email.trim(), name: name.trim(), password }
        : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Falha na autenticação.");
      }

      onAuthenticated(data.token, data.user);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Erro ao autenticar no servidor.";
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col justify-between p-6">
      {/* Top Minimal Brand Header */}
      <header className="max-w-md w-full mx-auto pt-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display">
            LéxicoNuvem
          </span>
          <span className="text-xs text-slate-400">
            · Intercept Brasil
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          noindex / robots.txt ativo
        </span>
      </header>

      {/* Main Auth Card */}
      <main className="max-w-md w-full mx-auto my-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              {requiresSetup ? (
                <UserPlus className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight font-display">
              {requiresSetup
                ? "Configurar Administrador Inicial"
                : "Acesso Restrito — Login"}
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              {requiresSetup
                ? "Defina o e-mail e a senha do administrador para proteger a aplicação antes de publicar. A senha é criptografada no servidor (scrypt)."
                : "Insira suas credenciais autorizadas para acessar o estúdio de análise qualitativa e Word Cloud da pesquisa Intercept Brasil."}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2"
            >
              <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {requiresSetup && (
              <div>
                <label
                  htmlFor="auth-name-input"
                  className="block text-xs font-semibold text-slate-800 mb-1.5"
                >
                  Nome do Administrador
                </label>
                <input
                  id="auth-name-input"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Pedro Resende"
                  className="w-full px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email-input"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                E-mail Corporativo
              </label>
              <input
                id="auth-email-input"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@tibinvestiga.com.br"
                className="w-full px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password-input"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                {requiresSetup
                  ? "Criar Senha de Administrador (mín. 8 caracteres)"
                  : "Senha de Acesso"}
              </label>
              <input
                id="auth-password-input"
                type="password"
                required
                minLength={requiresSetup ? 8 : 1}
                autoComplete={
                  requiresSetup ? "new-password" : "current-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            {requiresSetup && (
              <div>
                <label
                  htmlFor="auth-confirm-password-input"
                  className="block text-xs font-semibold text-slate-800 mb-1.5"
                >
                  Confirmar Senha
                </label>
                <input
                  id="auth-confirm-password-input"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              <KeyRound className="w-4 h-4" />
              {isSubmitting
                ? "Verificando credenciais..."
                : requiresSetup
                  ? "Ativar Conta de Administrador e Entrar"
                  : "Entrar no LéxicoNuvem"}
            </button>
          </form>

          {requiresSetup && (
            <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
              <strong>Dica para Produção:</strong> Você também pode definir{" "}
              <code className="font-mono-tabular text-slate-700">ADMIN_EMAIL</code> e{" "}
              <code className="font-mono-tabular text-slate-700">ADMIN_PASSWORD</code>{" "}
              no painel <strong>Settings &gt; Secrets</strong> do AI Studio para
              fixar uma senha master permanente.
            </div>
          )}
        </div>
      </main>

      {/* Bottom Anti-Indexing Footer */}
      <footer className="max-w-md w-full mx-auto pb-4 text-center text-[11px] text-slate-400">
        Aplicação protegida contra indexação por motores de busca (Googlebot bloqueado via{" "}
        <a
          href="/robots.txt"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-slate-600"
        >
          /robots.txt
        </a>{" "}
        e cabeçalho HTTP <code className="font-mono-tabular">X-Robots-Tag: noindex</code>).
      </footer>
    </div>
  );
};
