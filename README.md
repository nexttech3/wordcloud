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
- **Arquitetura de 2 Agentes Especialistas em Paralelo**:
  - **Agente 1 — Quantitativo & Estruturador JSON (Python)**: executa código Python (`code_execution` em Sandbox Linux ou execução direta) para ler 100% das respostas, auditar contagens de menções e respondentes únicos (`respondentCount`, `respondentPct`), aglutinar sinônimos/variações em até 60 conceitos canônicos, redigir explicações fluidas por conceito e gerar JSON válido via `json.dumps()`.
  - **Agente 2 — Qualitativo Sênior (`gemini-4-carbon`, `thinking_level: "high"`)**: roda simultaneamente em prosa editorial livre (sem restrição rígida de schema JSON) para preservar capacidade máxima de reflexão e redigir a **Síntese Executiva** e o **Relatório Analítico Fluido** (4 a 5 parágrafos).
  - **Fusão Unificada**: ao término de ambos (`Promise.all`), o servidor combina os clusters verificados pelo Agente 1 com o relatório qualitativo profundo do Agente 2 em uma única entrega, exibindo em tempo real o painel de rastreamento (*proof of work*) via streaming NDJSON.
  - **Timeouts Altos & Keep-Alive**: timeout de **5 minutos (`300.000 ms`)** por agente na análise principal, **3 minutos (`180.000 ms`)** no aprofundamento por conceito e *heartbeats* a cada 3,5 segundos para evitar queda de conexão em análises longas.
- **Estúdio Interativo de Word Cloud & Inspeção de Nuances**:
  - Customização de paleta editorial, tipografia, geometria (espiral arquimediana/retangular), orientação, escala, **métrica de peso (respondentes únicos vs. menções totais)**, espaçamento e contador de sinônimos.
  - Clique em qualquer conceito da nuvem para inspecionar sinônimos aglutinados, subtemas internos, nuances qualitativas, temas correlacionados e trechos originais, fazer **aglutinação manual** entre conceitos ou solicitar um **Aprofundamento de Nuances** (com pergunta específica do analista, ancorado no `interactionId` da análise base).
- **Biblioteca de Análises Salvas & Exportação Completa**:
  - Salvamento compartilhado com a equipe (via backend + Firebase Firestore) para retomar pesquisas anteriores.
  - Exportação da nuvem em **SVG / PNG** e do relatório completo em **Markdown (`.md`)**, **Tabela (`.csv`)** e **JSON (`.json`)**.

---

## 2. Arquitetura Técnica

### Stack Utilizada
- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide Icons.
- **Backend**: Node.js 22+ com Express (`server.ts`), rodando em modo desenvolvimento via `tsx` com `vite.middlewares` e em produção diretamente com `node server.ts` servindo o build estático `dist/`.
- **IA (Server-Side)**: SDK `@google/genai` (Interactions API em `v1beta`), sempre invocado exclusivamente pelo servidor — a `GEMINI_API_KEY` nunca é exposta ao navegador.
- **Banco de Dados & Regras**: Firebase Firestore (`firebase` v13) com regras declarativas em `firestore.rules` validadas por `@firebase/eslint-plugin-security-rules`.

### Fluxo da Análise (`/api/analyze-corpus`)

```text
[CSV / Texto + System Prompt + Pergunta (1ª linha)]
                        │
                        ▼
        POST /api/analyze-corpus (NDJSON Stream + Heartbeat 3.5s)
                        │
        ┌───────────────┴────────────────┐
        ▼                                ▼
  Agente 1 (Quantitativo)         Agente 2 (Qualitativo Sênior)
  Python Code Execution /         gemini-4-carbon (thinking_level: "high")
  Sandbox Linux (gemini-4-neon)   Prosa livre (sem schema JSON rígido)
  • Lê 100% do CSV                • Lê 100% do CSV + Pergunta
  • Conta e aglutina sinônimos    • Reflexão qualitativa profunda
  • Serializa JSON (json.dumps)   • Síntese Executiva + Relatório Fluido
  • Timeout: 300s                 • Timeout: 300s
        │                                │
        └───────────────┬────────────────┘
                        ▼
             Fusão Final (Promise.all)
    Clusters Verificados + Relatório High Thinking
```

---

## 3. Segurança, Autenticação e Privacidade

- **Controle de Acesso Obrigatório & Rate Limiting**: toda a interface e rotas `/api/*` exigem autenticação via e-mail e senha, com proteção contra força bruta (`SlidingWindowRateLimiter`, HTTP `429`) em `/api/auth/login` e `/api/auth/setup-admin`.
- **Criptografia, Persistência & Sessões**: senhas são armazenadas com hash `crypto.scrypt` + *salt* aleatório e comparação resistente a *timing attacks* (`timingSafeEqual`) em banco SQLite (`node:sqlite`, configurável via `DATA_DIR`). Sessões utilizam cookie `HttpOnly; SameSite=Lax` (`lexiconuvem_session`) e/ou token Bearer em memória React (nunca em `localStorage` ou `sessionStorage`).
- **Firestore Restrito à Equipe**: as regras em `firestore.rules` exigem `isTeamMember()` (e-mail verificado `@tibinvestiga.com.br` ou cadastro explícito em `/admins` ou `/teamMembers`), bloqueando acesso de contas externas.
- **Bootstrap & Módulo Admin**:
  - Caso `ADMIN_EMAIL` e `ADMIN_PASSWORD` não estejam definidos nos Secrets do ambiente, o primeiro acesso exibe uma tela única para definição da senha do administrador inicial (`pedro.resende@tibinvestiga.com.br`).
  - Administradores podem criar, alterar senha e remover contas da equipe pelo **Módulo Admin**.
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
    │   ├── AuthGateScreen.tsx        # Tela de login e configuração inicial de senha
    │   ├── AdminModuleModal.tsx      # Gestão de usuários e perfis (admin/analista)
    │   ├── CorpusInputPanel.tsx      # Upload de CSV, System Prompt, Pergunta e seleção de modo
    │   ├── DesignStudioBar.tsx       # Controles visuais da nuvem de palavras
    │   ├── WordCloudCanvas.tsx       # Renderização SVG interativa e exportação PNG/SVG
    │   ├── SynonymClusterInspector.tsx # Inspeção de sinônimos, nuances, aglutinação e deep-dive
    │   └── SavedAnalysesModal.tsx    # Salvar, carregar e exportar análises (.MD/.CSV/.JSON)
    └── utils/
        ├── portugueseNlp.ts          # Parser CSV, stopwords PT-BR, pré-contagem e heurísticas locais
        ├── portugueseNlp.test.ts     # Testes unitários de NLP, CSV, auth e exportação
        ├── cloudLayout.ts            # Algoritmo de posicionamento espacial da nuvem
        ├── analysisExport.ts         # Exportadores completos em Markdown, CSV e JSON
        ├── authStore.ts              # Utilitários de autenticação e validação de sessão
        ├── jsonRepair.ts             # Parser resiliente para reparo de JSON
        └── sampleCorpora.ts          # Exemplos editoriais de demonstração (Intercept Brasil)
```

---

## 5. Rotas da API (`server.ts`)

| Método | Rota | Autenticação | Descrição |
| :--- | :--- | :---: | :--- |
| `GET` | `/robots.txt` | Pública | Bloqueia indexação por buscadores. |
| `GET` | `/api/auth/status` | Pública | Informa se o bootstrap inicial de senha é necessário. |
| `POST` | `/api/auth/setup-admin` | Pública (1x) | Cria a senha do administrador principal no primeiro acesso. |
| `POST` | `/api/auth/login` | Pública | Autentica e retorna token Bearer + cookie `HttpOnly` + dados do usuário. |
| `GET` | `/api/auth/me` | Sessão | Valida e retorna o usuário autenticado atual. |
| `POST` | `/api/auth/logout` | Sessão | Revoga o token de sessão no servidor e limpa o cookie. |
| `GET` | `/api/admin/users` | Admin | Lista contas cadastradas. |
| `POST` | `/api/admin/users` | Admin | Cria novo usuário da equipe (`admin` ou `analyst`). |
| `PATCH` / `POST` | `/api/admin/users/:id/password` | Admin | Atualiza senha de um usuário e revoga sessões ativas. |
| `DELETE` | `/api/admin/users/:id` | Admin | Remove conta de usuário da equipe. |
| `GET` | `/api/saved-analyses` | Sessão | Lista análises compartilhadas (`team`) e privadas do autor. |
| `POST` | `/api/saved-analyses` | Sessão | Salva ou atualiza uma análise completa (valida autoria/admin). |
| `DELETE` | `/api/saved-analyses/:id` | Sessão | Remove uma análise salva (autor ou admin). |
| `POST` | `/api/analyze-corpus` | Sessão | Executa os **2 agentes em paralelo** e transmite progresso/resultado via NDJSON. |
| `POST` | `/api/inspect-cluster-nuances` | Sessão | Aprofunda nuances e responde perguntas específicas sobre um conceito da nuvem. |

---

## 6. Configuração, Testes e Deploy

### Variáveis de Ambiente
Consulte `.env.example` (em produção / AI Studio, configure via **Settings > Secrets**):

- `GEMINI_API_KEY` *(obrigatória)*: chave da Gemini API utilizada exclusivamente no servidor.
- `APP_URL` *(injetada em produção)*: URL pública do serviço Cloud Run.
- `ADMIN_EMAIL` *(opcional)*: e-mail do administrador master (sobrescreve o bootstrap inicial).
- `ADMIN_PASSWORD` *(opcional)*: senha do administrador master.
- `DATA_DIR` *(opcional, padrão `.data/`)*: diretório onde o banco SQLite (`lexiconuvem.db`) é gravado.
- `PORT` *(opcional, padrão `3000`)*: porta HTTP escutada pelo servidor.

### Infraestrutura Google Cloud / Firebase
- **Projeto Google Cloud / Firebase**: `nimble-sight-456114-d6`
- **Serviço Cloud Run**: `analisepesquisa`
- **Banco Firestore**: `ai-studio-lxiconuvemwordcl-209218cc-146c-405c-bcfe-421d350997b7`

### Comandos Principais

```bash
# Instalar dependências
npm install

# Rodar em desenvolvimento (Express + Vite middlewares na porta 3000)
npm run dev

# Verificar tipos TypeScript
npm run lint

# Gerar build de produção (pasta dist/)
npm run build

# Iniciar servidor de produção (Cloud Run)
npm start

# Executar suíte de testes unitários e de segurança Firestore
npm test

# Validar regras do Firestore com ESLint de segurança
npx eslint firestore.rules
```

> **Nota sobre Deploy no Cloud Run**: `server.ts` importa diretamente os módulos compartilhados de `./src/utils/authStore.ts` e `./src/utils/jsonRepair.ts` (executável nativamente em Node.js 22+/26 ou via `tsx`), escutando `0.0.0.0:${PORT || 3000}` e servindo automaticamente o bundle estático de `dist/`. Para persistência durável no Cloud Run entre revisões/instâncias, monte um volume persistente em `DATA_DIR` ou conecte os usuários ao Firebase Firestore.
