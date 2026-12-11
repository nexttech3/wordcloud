# LéxicoNuvem — Estúdio de Análise Qualitativa & Word Cloud (Intercept Brasil)

O **LéxicoNuvem** é uma aplicação web full-stack desenvolvida para análise estratégica de respostas abertas de pesquisas com leitores do **Intercept Brasil**. A plataforma combina higienização linguística em português, processamento paralelo com dois agentes especialistas (quantitativo em Python + qualitativo de alta reflexão), visualização interativa em nuvem de palavras, aprofundamento de nuances por termo, persistência compartilhada na nuvem e exportação completa de relatórios.

---

## 1. Principais Funcionalidades

- **Ingestão Direta de CSV (RFC 4180) ou Texto Colado**:
  - Ao anexar um arquivo `.csv` (inclusive com células multilinhas entre aspas), a **1ª linha (cabeçalho)** é extraída automaticamente como a **Pergunta Geradora da Pesquisa** (contexto) e **100% das linhas a partir da 2ª linha** são tratadas como respostas abertas.
  - Pré-contagem instantânea no navegador com contagem de **menções totais** e **respondentes únicos (%)** por conceito.
- **Contextualização Editorial Configurável**:
  - Campo de **System Prompt** editável (com preset *Padrão Intercept*) e **Pergunta Geradora** para instruir os agentes a ignorar ecos do enunciado e agrupar termos sob eixos editoriais relevantes.
  - Remoção automática de conectores, preposições e muletas conversacionais em português, além de lista de palavras bloqueadas customizáveis pelo analista.
- **Arquitetura Antigravity em 2 Etapas (2 Agentes + Classificador na Mesma Sessão)**:
  - **Etapa 1 — Agente 1 (Quantitativo · `antigravity-preview-09-2026` / `gemini-4-neon`)**: lê 100% do arquivo `data/pesquisa.csv` em Python, extrai a pergunta geradora da 1ª linha, remove conectores e ecos do enunciado, e calcula contagens de menções, respondentes únicos (`respondentCount`, `respondentPct`), n-gramas e coocorrências.
  - **Etapa 1 — Agente 2 (Qualitativo · `antigravity-preview-09-2026` / `gemini-4-carbon`)**: roda em paralelo sobre o mesmo CSV guiado pelo **System Prompt** e pela pergunta do cabeçalho (sem categorias ou temas pré-fixados), redigindo a **Síntese Executiva**, o **Relatório Analítico Fluido** e a **Taxonomia Emergente**.
  - **Etapa 2 — Classificador na Mesma Sessão Antigravity**: encadeado via `previous_interaction_id` na sessão do Agente 1 (`environment: "remote"`), cruza a auditoria Python com a taxonomia emergente do Agente 2 para aglutinar sinônimos, classificar em eixos dinâmicos e extrair subtemas, nuances e citações reais em JSON verificado.
  - **Timeouts Altos & Keep-Alive**: timeout de **5 minutos (`300.000 ms`)** por etapa na análise principal, **3 minutos (`180.000 ms`)** no aprofundamento por conceito e *heartbeats* a cada 3,5 segundos para evitar queda de conexão em análises longas.
- **Estúdio Interativo de Word Cloud & Inspeção de Nuances**:
  - Customização de paleta editorial, tipografia, geometria (espiral arquimediana/retangular), orientação, escala, **métrica de peso (respondentes únicos vs. menções totais)**, espaçamento e contador de sinônimos.
  - Clique em qualquer conceito da nuvem para inspecionar sinônimos aglutinados, subtemas internos, nuances qualitativas, temas correlacionados e trechos originais, fazer **aglutinação manual** entre conceitos ou solicitar um **Aprofundamento com IA** diretamente na sessão Antigravity ativa.
- **Biblioteca de Análises Compartilhada, Visualizador & Links Diretos**:
  - Aba dedicada de **Biblioteca** para qualquer usuário autenticado pesquisar (título, pergunta, tags, autor e termos), filtrar (`Todas`, `Equipe`, `Minhas`) e abrir análises salvas sem precisar recriar a pesquisa.
  - **Modo Visualizador Dedicado (`/?analise=<id>`)**: link direto compartilhável que carrega a nuvem exatamente com o visual salvo (`designConfig`), KPIs, explicação por termo e relatório estratégico completo — além do botão **Abrir no Estúdio** para editar ou atualizar sem duplicar.
  - Exportação da nuvem em **SVG / PNG** e do relatório completo em **Markdown (`.md`)**, **Tabela (`.csv`)** e **JSON (`.json`)**.

---

## 2. Arquitetura Técnica

### Stack Utilizada
- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide Icons.
- **Backend**: Node.js 22+ com Express (`server.ts` via `tsx server.ts`), servindo o build estático `dist/` em produção e middlewares Vite em desenvolvimento.
- **IA (Server-Side)**: SDK `@google/genai` (Interactions API em `v1beta` + Antigravity Managed Agent `antigravity-preview-09-2026`), sempre invocado exclusivamente pelo servidor — a `GEMINI_API_KEY` nunca é exposta ao navegador.
- **Persistência Dual (Google Cloud Run + Local)**:
  - **Produção / Google Cloud Run**: persistência automática em **Google Cloud Firestore** via `@google-cloud/firestore` (coleções `savedAnalyses`, `appUsers`, `appSessions` e `appSettings`), usando Application Default Credentials (ADC) — os dados **não se perdem** ao reiniciar revisões ou escalar containers.
  - **Local / Fallback**: banco SQLite nativo (`node:sqlite` em `.data/lexiconuvem.db`) quando executado offline ou com `PERSISTENCE_BACKEND=sqlite`.
  - **Regras Declarativas**: `firestore.rules` validado por `@firebase/eslint-plugin-security-rules`.

### Fluxo da Análise (`/api/analyze-corpus`)

```text
[CSV / Texto + System Prompt + Pergunta (1ª linha)]
                        │
                        ▼
        POST /api/analyze-corpus (NDJSON Stream + Heartbeat 3.5s)
                        │
        ┌───────────────┴────────────────┐
        ▼                                ▼
  Etapa 1 · Agente 1               Etapa 1 · Agente 2
  Antigravity (gemini-4-neon)      Antigravity (gemini-4-carbon)
  • Lê 100% de data/pesquisa.csv   • Lê respostas + System Prompt
  • Conta menções e respondentes   • Síntese + Relatório Analítico
  • Auditoria quantitativa Python  • Descobre Taxonomia Emergente
        │                                │
        └───────────────┬────────────────┘
                        ▼
   Etapa 2 · Classificador (mesma sessão Antigravity via previous_interaction_id)
   • Classifica em categorias emergentes (sem nada fixo)
   • Aglutina sinônimos e extrai subtemas, nuances e citações reais
```

---

## 3. Segurança, Autenticação e Privacidade

- **Controle de Acesso Obrigatório & Rate Limiting**: toda a interface e rotas `/api/*` exigem autenticação via e-mail e senha, com proteção contra força bruta (`SlidingWindowRateLimiter`, HTTP `429`) em `/api/auth/login` e `/api/auth/setup-admin`.
- **Criptografia, Persistência & Sessões**: senhas são armazenadas com hash `crypto.scrypt` + *salt* aleatório e comparação resistente a *timing attacks* (`timingSafeEqual`) em banco SQLite (`node:sqlite`, configurável via `DATA_DIR`). Sessões utilizam cookie `HttpOnly; SameSite=Lax` (`lexiconuvem_session`) e/ou token Bearer em memória React (nunca em `localStorage` ou `sessionStorage`).
- **Firestore para Análises Salvas**: as regras em `firestore.rules` exigem `isSignedIn()` (`request.auth != null && request.auth.token.email_verified == true`), permitindo que qualquer login Firebase/Google verificado leia/liste análises `visibility == 'team'` e crie ou gerencie suas próprias análises com validação estrita de schema.
- **Bootstrap, Módulo Admin & Chave Gemini**:
  - Caso `ADMIN_EMAIL` e `ADMIN_PASSWORD` não estejam definidos nos Secrets do ambiente, o primeiro acesso exibe uma tela única para definição da senha do administrador inicial (`pedro.resende@tibinvestiga.com.br`).
  - Administradores podem criar, alterar senha e remover contas da equipe, além de configurar, testar e remover a chave `GEMINI_API_KEY` diretamente no **Módulo Admin** (persistida apenas no SQLite do servidor).
- **Anti-Indexação (Privacidade Editorial)**:
  - Arquivo `/public/robots.txt` e rota `/robots.txt` com `Disallow: /` para todos os crawlers.
  - Meta tags `<meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex">` no `index.html`.
  - Cabeçalho HTTP global `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex` em todas as respostas do `server.ts`.

---

## 4. Estrutura do Projeto

```text
├── server.ts                         # Servidor Express autocontido (API, Auth, 2 Agentes, Static dist/)
├── index.html                        # Entrypoint HTML com meta tags anti-indexação
├── vite.config.ts                    # Configuração Vite 8 + Tailwind CSS 4
├── package.json                      # Scripts e dependências
├── .env.example                      # Modelo de variáveis de ambiente
├── public/
│   └── robots.txt                    # Bloqueio a mecanismos de busca
├── firebase-applet-config.json       # Configuração do projeto Firebase/Firestore
├── firebase-blueprint.json           # Schema lógico do Firestore
├── firestore.rules                   # Regras de segurança implantadas no Firestore
├── firestore.rules.test.ts           # Testes automatizados de segurança das regras
├── security_spec.md                  # Especificação de segurança das regras Firestore
└── src/
    ├── main.tsx                      # Bootstrap React
    ├── App.tsx                       # Shell principal, estado da análise e orquestração da UI
    ├── firebase.ts                   # Inicialização cliente Firebase/Firestore
    ├── index.css                     # Estilos globais (Tailwind CSS 4)
    ├── components/
    │   ├── AuthGateScreen.tsx          # Tela de login e configuração inicial de senha
    │   ├── AdminModuleModal.tsx        # Gestão de usuários, status de persistência e GEMINI_API_KEY
    │   ├── AnalysisLibraryView.tsx     # Espaço dedicado da Biblioteca com busca, filtros e cards
    │   ├── SavedAnalysisViewer.tsx     # Visualizador dedicado (/?analise=<id>) e exportações
    │   ├── SaveAnalysisModal.tsx       # Modal de salvar/atualizar análise e exportar arquivos
    │   ├── CorpusInputPanel.tsx        # Upload de CSV, System Prompt, Pergunta e seleção de modo
    │   ├── DesignStudioBar.tsx         # Controles visuais da nuvem de palavras
    │   ├── WordCloudCanvas.tsx         # Renderização SVG interativa e exportação PNG/SVG
    │   └── SynonymClusterInspector.tsx # Inspeção de sinônimos, nuances, aglutinação e deep-dive
    └── utils/
        ├── portugueseNlp.ts            # Parser CSV, stopwords PT-BR e métricas
        ├── portugueseNlp.test.ts       # Testes unitários de NLP, persistência e exportação
        ├── cloudLayout.ts              # Algoritmo de posicionamento espacial da nuvem
        ├── analysisExport.ts           # Sumários, tags e exportadores Markdown, CSV e JSON
        ├── authStore.ts                # Regras de autenticação, SQLite store e sanitização
        ├── persistenceLayer.ts         # Camada unificada Firestore (Cloud Run) + fallback SQLite
        ├── jsonRepair.ts               # Parser resiliente para reparo de JSON
        └── sampleCorpora.ts            # Preset padrão de System Prompt
```

---

## 5. Rotas da API (`server.ts`)

| Método | Rota | Autenticação | Descrição |
| :--- | :--- | :---: | :--- |
| `GET` | `/robots.txt` | Pública | Bloqueia indexação por buscadores. |
| `GET` | `/api/health` | Pública | Healthcheck para Cloud Run (retorna backend de persistência ativo). |
| `GET` | `/api/auth/status` | Pública | Informa se o bootstrap inicial de senha é necessário. |
| `POST` | `/api/auth/setup-admin` | Pública (1x) | Cria a senha do administrador principal no primeiro acesso. |
| `POST` | `/api/auth/login` | Pública | Autentica e retorna token Bearer + cookie `HttpOnly` + dados do usuário. |
| `GET` | `/api/auth/me` | Sessão | Valida e retorna o usuário autenticado atual. |
| `POST` | `/api/auth/logout` | Sessão | Revoga o token de sessão no servidor e limpa o cookie. |
| `GET` | `/api/admin/users` | Admin | Lista contas cadastradas e status de persistência (`storageStatus`). |
| `POST` | `/api/admin/users` | Admin | Cria novo usuário da equipe (`admin` ou `analyst`). |
| `PATCH` / `POST` | `/api/admin/users/:id/password` | Admin | Atualiza senha de um usuário e revoga sessões ativas. |
| `DELETE` | `/api/admin/users/:id` | Admin | Remove conta de usuário da equipe. |
| `GET` | `/api/admin/gemini-config` | Admin | Consulta status e origem (`admin-ui`, `env`, `none`) da chave Gemini mascarada. |
| `PUT` | `/api/admin/gemini-config` | Admin | Salva a chave `GEMINI_API_KEY` no servidor (Firestore / SQLite). |
| `DELETE` | `/api/admin/gemini-config` | Admin | Remove a chave salva pelo painel admin (voltando à variável de ambiente, se existir). |
| `POST` | `/api/admin/gemini-config/test` | Admin | Valida conexão com a API Gemini sem consumir tokens de geração. |
| `GET` | `/api/saved-analyses` | Sessão | Lista sumários leves das análises compartilhadas (`team`) e privadas do autor. |
| `GET` | `/api/saved-analyses/:id` | Sessão | Carrega a análise completa para o Visualizador ou Estúdio. |
| `POST` | `/api/saved-analyses` | Sessão | Cria nova análise salva (exige ao menos 1 termo gerado). |
| `PUT` | `/api/saved-analyses/:id` | Sessão | Atualiza análise existente sem duplicar (valida autoria/admin). |
| `DELETE` | `/api/saved-analyses/:id` | Sessão | Remove uma análise salva (autor ou admin). |
| `POST` | `/api/analyze-corpus` | Sessão | Executa os **2 agentes em paralelo** e transmite progresso/resultado via NDJSON. |
| `POST` | `/api/inspect-cluster-nuances` | Sessão | Aprofunda nuances e responde perguntas específicas sobre um conceito da nuvem. |

---

## 6. Configuração, Testes e Deploy

### Variáveis de Ambiente
Consulte `.env.example` (em produção / AI Studio, configure via **Settings > Secrets**):

- `GEMINI_API_KEY` *(opcional se configurada no Módulo Admin)*: chave da Gemini API utilizada exclusivamente no servidor.
- `APP_URL` *(injetada em produção)*: URL pública do serviço Cloud Run.
- `ADMIN_EMAIL` *(opcional)*: e-mail do administrador master (sobrescreve o bootstrap inicial).
- `ADMIN_PASSWORD` *(opcional)*: senha do administrador master.
- `PERSISTENCE_BACKEND` *(opcional, padrão `auto`)*: `auto` (usa Firestore automaticamente no Cloud Run/GCP e SQLite localmente), `firestore` ou `sqlite`.
- `FIRESTORE_ENABLED` *(opcional)*: `true` para forçar Firestore localmente (requer ADC) ou `false` para forçar SQLite.
- `FIREBASE_PROJECT_ID` / `FIRESTORE_DATABASE_ID` *(opcionais)*: sobrescrevem o projeto/banco padrão lido de `firebase-applet-config.json`.
- `DATA_DIR` *(opcional, padrão `.data/`)*: diretório onde o banco SQLite fallback (`lexiconuvem.db`) é gravado.
- `PORT` *(opcional, padrão `3000` local / `8080` no `Dockerfile`)*: porta HTTP escutada pelo servidor.

### Infraestrutura Google Cloud / Firebase
- **Projeto Google Cloud / Firebase**: `nimble-sight-456114-d6`
- **Serviço Cloud Run**: `analisepesquisa`
- **Banco Firestore**: `ai-studio-lxiconuvemwordcl-209218cc-146c-405c-bcfe-421d350997b7`

### Deploy no Google Cloud Run (puxando direto do GitHub)

O repositório já inclui `Dockerfile` (Node 22, build do Vite e inicialização na porta `8080`) e `.dockerignore`:

1. **Conectar o repositório no Cloud Run**:
   - No console do Google Cloud Run → **Create Service** (ou **Continuously deploy from a repository**) → selecione o repositório GitHub (`Dockerfile` na raiz).
2. **Permissão IAM para Persistência no Firestore**:
   - Na aba **Security** do serviço Cloud Run, verifique a **Service Account** associada ao container (ex.: `<PROJECT_NUMBER>-compute@developer.gserviceaccount.com` ou uma conta dedicada) e garanta a permissão **`Cloud Datastore User` (`roles/datastore.user`)** no projeto `nimble-sight-456114-d6`.
   - Caso o serviço Cloud Run rode no mesmo projeto do Firestore, o app detecta o ambiente Cloud Run (`K_SERVICE`), valida o banco configurado e ativa o **Google Cloud Firestore** automaticamente ao subir.
3. **Variáveis de Ambiente e Timeout recomendados no Cloud Run**:
   - **Request Timeout (`--timeout=900`)**: recomenda-se configurar o Request Timeout para **`900s` (15 minutos)** no serviço Cloud Run (*Edit & deploy new revision → Container(s) → Settings → Request timeout*, ou `gcloud run services update analisepesquisa --timeout=900`). Manter a resposta via streaming HTTP longo preserva o *scale-to-zero* sem sofrer throttling de CPU entre requisições (como aconteceria com jobs em background sem *CPU always allocated*).
   - `GEMINI_API_KEY`: sua chave da API Gemini *(ou configure depois pelo Módulo Admin, que também persiste no Firestore)*.
   - `ADMIN_EMAIL` e `ADMIN_PASSWORD`: recomendados para fixar o administrador master via Secrets.
   - `PERSISTENCE_BACKEND=firestore` *(opcional; já é o padrão automático no Cloud Run)*.
4. **Verificação pós-deploy (Persistência de Sessões e Análises)**:
   - Acesse `GET /api/health` e confirme `"backend": "firestore"`. Se estiver em `"sqlite"`, tokens de login se perdem caso o Cloud Run reinicie ou escale para múltiplas instâncias (causando `401`).
   - No **Módulo Admin → Blindagem & Persistência**, o card **Persistência de Dados** exibirá `Google Cloud Firestore — Pronto para Cloud Run`.

### Comandos Principais

```bash
# Instalar dependências
npm install --legacy-peer-deps

# Rodar em desenvolvimento (Express + Vite middlewares na porta 3000)
npm run dev

# Verificar tipos TypeScript
npm run lint

# Gerar build de produção (pasta dist/)
npm run build

# Iniciar servidor de produção
npm start

# Executar suíte de testes unitários e de segurança Firestore
npm test

# Validar regras do Firestore com ESLint de segurança
npx eslint firestore.rules
```
