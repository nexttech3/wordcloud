# Changelog — LéxicoNuvem

Todas as mudanças relevantes de arquitetura, funcionalidades, persistência e segurança do projeto estão registradas neste arquivo.

---

## [2026-12-11] Barra de Progresso ao Vivo, Auditoria Determinística (`id_respondente`) e Fix `401`

### Adicionado & Corrigido
- **Barra de Progresso Real, Cronômetro, Heartbeat e Log ao Vivo (`src/components/WordCloudCanvas.tsx`)**:
  - Indicador estruturado (`Fase 1 de 2` → `Fase 2 de 2`) com barra de progresso (`6%` a `100%`), 3 cards de status (`Agente 1 · Python`, `Agente 2 · Qualitativo`, `Etapa 2 · Classificador`), cronômetro (`MM:SS`), status da conexão em tempo real (`Conexão ativa · último sinal há Xs`) e caixa de **Log em Tempo Real** com scroll automático.
- **Fim da Falha Silenciosa & Melhorias na Etapa 2 (`server.ts`, `src/App.tsx`)**:
  - Detecta encerramento prematuro do stream NDJSON (ex.: timeout de 5 min do Cloud Run) ou retorno com `clusters` vazios e exibe erro explícito com botão **"Ver log da última execução"** preservando todos os eventos recebidos.
  - Timeouts calibrados (`180s` por agente na Etapa 1, `120s` na Etapa 2 Antigravity e `90s` no Classificador estruturado rápido com `thinking_level: "low"` e amostra balanceada de até 45k chars).
- **Eliminação do `401` Ruidoso no Carregamento Inicial (`server.ts`, `src/App.tsx`)**:
  - `GET /api/auth/status` agora já inclui `user` (quando autenticado), removendo a chamada anônima a `/api/auth/me` antes do login. Se `/api/analyze-corpus` receber `401` por sessão expirada, limpa o estado local e volta para a tela de login.
- **Modelo Único de Respondentes (`id_respondente`) & Auditoria Determinística (`src/utils/portugueseNlp.ts`, `server.ts`, `src/components/CorpusInputPanel.tsx`)**:
  - `parseSurveyCsvOrText` agora extrai `structuredResponses: SurveyResponseRow[]` (preservando parágrafos internos dentro da mesma célula para que 1 linha RFC 4180 = 1 respondente) e detecta/preserva coluna numérica `ID` em CSVs multi-coluna.
  - O arquivo montado no sandbox Antigravity (`data/pesquisa.csv`) usa formato RFC 4180 padronizado com `id_respondente` e informa o total exato `N` aos agentes (`csv.DictReader`).
  - Nova função `verifyAndAuditClusters` recalcula deterministicamente `totalCount`, `respondentCount` e `respondentPct` sobre **100% das respostas reais** usando contagem por fronteira de palavra Unicode (evitando falsos positivos de substring como `"rio"` dentro de `"prioridade"` e suportando expressões compostas como `"violência policial"`), descarta termos alucinados com 0 ocorrências e valida/substitui citações não literais em `contexts`.
- **Cloud Run Timeout (`README.md`)**: documentada recomendação de configurar `--timeout=900` (15 min) no Cloud Run preservando *scale-to-zero*.

---

## [2026-12-11] `d719a05` — Biblioteca de Análises Compartilhada & Persistência Cloud Run (Firestore)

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
