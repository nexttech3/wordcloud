# Changelog — LéxicoNuvem

Todas as mudanças relevantes de arquitetura, funcionalidades, persistência e segurança do projeto estão registradas neste arquivo.

---

## [2026-12-11] Biblioteca de Análises Compartilhada & Persistência Cloud Run (Firestore)

### Adicionado
- **Espaço Dedicado da Biblioteca (`src/components/AnalysisLibraryView.tsx`)**:
  - Nova aba **Biblioteca** no cabeçalho principal exibindo o total de análises acessíveis (`Todas`, `Equipe`, `Minhas`) e o backend de persistência ativo (`Firestore Cloud` ou `SQLite Local`).
  - Busca textual por título, pergunta da pesquisa, resumo executivo, fonte, autor, tags e principais termos; ordenação por data (`Mais recentes` / `Mais antigas`), número de respondentes e título (`A–Z`).
  - Cards com ações rápidas para **Visualizar**, **Copiar link**, **Abrir no Estúdio** e **Excluir** (restrita a autor ou admin, com confirmação inline).
- **Visualizador Dedicado & Links Diretos (`src/components/SavedAnalysisViewer.tsx` + `?analise=<id>`)**:
  - Qualquer usuário autenticado no app pode abrir uma análise via Biblioteca ou link direto `/?analise=<id>` com sincronização via `window.history.replaceState`.
  - Renderiza a nuvem de palavras com o visual exato salvo (`designConfig`), KPIs quantitativos, explicações por termo e relatório estratégico em modo de leitura (`SynonymClusterInspector` com `readOnly={true}`), além de exportação em `.MD`, `.CSV` e `.JSON`.
- **Modal de Salvamento & Atualização sem Duplicatas (`src/components/SaveAnalysisModal.tsx`)**:
  - Escolha explícita entre **Atualizar análise existente** (`PUT /api/saved-analyses/:id`, preservando o link e `createdAt`) ou **Salvar como nova cópia** (`POST /api/saved-analyses`).
  - Seletor de visibilidade (`Equipe` vs. `Privada`), tags opcionais e salvamento completo de `designConfig`, `step1Reflection` e `sourceMode`.
  - Bloqueio de salvamento quando não há termos gerados (`clusters.length === 0`).
- **Camada Unificada de Persistência Cloud Run (`src/utils/persistenceLayer.ts`)**:
  - Suporte nativo ao **Google Cloud Firestore** via `@google-cloud/firestore` para `savedAnalyses`, `appUsers`, `appSessions` e `appSettings`, ativado automaticamente no Cloud Run (`K_SERVICE`) ou com `PERSISTENCE_BACKEND=firestore`, com fallback automático para SQLite em ambiente local.
  - Validação inicial de conectividade com o Firestore (timeout de 6s) e alerta orientando a permissão IAM `roles/datastore.user` caso falhe.
- **Preparação de Deploy para Google Cloud Run**:
  - Criados `Dockerfile` (`node:22-slim`, build Vite e porta `8080`) e `.dockerignore`.
  - Adicionado endpoint público `GET /api/health` em `server.ts` reportando o backend ativo (`storage.backend`).
  - Exibição do status de persistência (`Google Cloud Firestore — Pronto para Cloud Run` vs. `SQLite Local — Fallback`) dentro do **Módulo Admin** (`AdminModuleModal.tsx`).
- **API REST de Análises Salvas (`server.ts`)**:
  - `GET /api/saved-analyses`: retorna sumários leves (`clusterCount`, `topTerms`, `tags` e metadados, sem trafegar `analyticalReport` ou todos os clusters na listagem).
  - `GET /api/saved-analyses/:id`: carrega análise completa respeitando visibilidade e autoria (`403`/`404`).
  - `POST /api/saved-analyses`: exige `clusters.length > 0` (`400` se vazio) e gera ID único.
  - `PUT /api/saved-analyses/:id`: atualiza análise preservando `id`, `authorId`, `authorName` e `createdAt`.
  - `DELETE /api/saved-analyses/:id`: remoção autorizada para autor ou admin.

### Alterado / Removido
- Removido o modal antigo `src/components/SavedAnalysesModal.tsx` (que misturava biblioteca, exportação e login Google secundário no cliente).
- Atualizados `src/utils/analysisExport.ts` (`sanitizeTags`, `toSavedAnalysisSummary`, `designConfig`, `tags`, defaults neutros) e `src/utils/authStore.ts` (`getAnalysisById`, `listAnalysisSummariesForUser`, `updateAnalysis`).
- Atualizado `package.json` (`engines.node >= 22.13.0`, `tsx` em `dependencies`, `start: "tsx server.ts"`).
- Adicionados testes unitários em `src/utils/portugueseNlp.test.ts` (22/22 passando) e guia de deploy no Cloud Run em `README.md`.

---

## [2026-12-11] `4b4512c` — Painel Gemini API no Admin, Regra Relaxada no Firestore e Pipeline Antigravity sem Temas Fixos
- Adicionada configuração persistente da `GEMINI_API_KEY` no **Módulo Admin** (`AdminModuleModal.tsx` + `AppSettingsStore`) com teste de conectividade e limpeza.
- Regras em `firestore.rules` ajustadas para `isSignedIn()` (`email_verified == true`), removendo restrição fixa de lista `/teamMembers`.
- Removidos temas/categorias fixos e pré-análise local falsa na inicialização; pipeline atualizado para 2 agentes Antigravity em paralelo + Classificador na mesma sessão (`previous_interaction_id`).

## [2026-12-11] `86c66d9` — Base LéxicoNuvem com Hardening de Segurança, SQLite, CSV RFC 4180 e Respondentes
- Autenticação com `crypto.scrypt`, rate limiting (`SlidingWindowRateLimiter`), cookie `HttpOnly` e módulo Admin.
- Persistência local em `node:sqlite`, parser CSV RFC 4180 com extração automática da pergunta no cabeçalho, contagem por respondentes únicos e blindagem anti-indexação (`robots.txt`, `X-Robots-Tag`, meta `noindex`).
