# TrainAI — Validador de Agentes de Conversação

**Data:** 2026-05-26
**Status:** Design aprovado, pronto para plano de implementação
**Autor:** Carlos Mariath
**Escopo:** MVP

---

## 1. Visão geral

TrainAI é uma ferramenta desktop para validar agentes de conversação. Em vez de fazer replay literal de conversas reais, a ferramenta extrai a **intenção** e o **perfil do cliente** de cada conversa e roda uma simulação entre dois agentes — uma persona simulando o cliente e o agente sob teste — para avaliar se o agente resolveria o problema. Um terceiro agente (juiz) avalia a transcrição contra critérios estruturados extraídos da conversa original.

### 1.1 Objetivos

- Validar agentes acessíveis via HTTP/API contra um conjunto de casos reais derivados de conversas existentes.
- Cobrir tanto **exploração caso-a-caso** (debug/tuning) quanto **bateria automatizada** (regressão de prompt/modelo).
- Permitir **comparação A/B** entre versões diferentes do mesmo agente.
- Arquitetura pluggável de conectores LLM para suportar Anthropic, HTTP custom e, no futuro, outros providers ("marketplace" de conectores).

### 1.2 Usuário-alvo

Uso pessoal/interno. Sem multi-tenant, autenticação, billing ou onboarding externo. Foco em produtividade técnica.

### 1.3 Não-objetivos (limites explícitos do MVP)

- Auth-code OAuth (browser flow) — somente `client_credentials` (e `password` como opção).
- Streaming token-a-token dentro de um turno — granularidade do streaming é por turno completo.
- Multi-tenant, accounts, sincronização entre máquinas.
- Marketplace de connectors com instalação por UI — MVP é "dropar arquivo na pasta".
- Templates de persona pré-criados / biblioteca curada — persona vem 100% do extrator.
- Replay literal de conversas históricas (escopo é simulação, não regravação).

---

## 2. Stack

- **Desktop:** Electron + React + TypeScript.
- **Persistência local:** SQLite via `better-sqlite3` em `app.getPath('userData')`.
- **Segredos:** keychain do SO via `keytar`. Nenhum segredo no banco.
- **LLM (MVP):** Anthropic via `@anthropic-ai/sdk`; conector `http-custom` para qualquer proxy/LLM compatível.

Stack uniforme em TS escolhida para reduzir atrito de runtime e maximizar ecossistema de SDKs de LLM.

---

## 3. Arquitetura & componentes

```
┌──────────────────────────────────────────────────┐
│  Electron Renderer (React + TS)                  │
│  Views: Cases | Agents | Connectors | Runs |     │
│         Compare | Settings                       │
└──────────────┬───────────────────────────────────┘
               │ Electron IPC (contextBridge)
┌──────────────▼───────────────────────────────────┐
│  Electron Main (Node.js + TS)                    │
│   • Janela, lifecycle, menu, auto-update         │
│   • SQLite (better-sqlite3)                      │
│   • Filesystem (uploads, exports, logs)          │
│   • Secrets (keytar)                             │
│   ┌────────────────────────────────────────────┐ │
│   │ Engine (módulo TS, mesmo processo)         │ │
│   │  • Orchestrator: extract → simulate → judge│ │
│   │  • ConnectorRegistry (./connectors/*)      │ │
│   │  • TargetAgentClient (HTTP genérico)       │ │
│   │  • AuthResolver (bearer, OAuth2 cc, ...)   │ │
│   │  • Parsers (heurísticos + LLM-assisted)    │ │
│   │  • EventBus (turn-by-turn → renderer)      │ │
│   └────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────┘
```

### 3.1 Responsabilidades por camada

- **Renderer (UI):** renderiza e dispara IPC. Nenhuma lógica de avaliação. Consome eventos de progresso por canal IPC para mostrar simulação turno-a-turno.
- **Main process:** ponto único de orquestração. Engine é módulo importado, sem sidecar. IPC é o único caminho entre UI e engine.
- **Engine:** subsistema autocontido (`/engine`), exposto via comandos IPC tipados. Não conhece Electron — é Node puro com `interfaces.ts` no topo. Permite, futuramente, expor o mesmo engine como CLI sem refatorar.
- **Connectors:** módulos TS em `/engine/connectors/`. MVP: `anthropic.ts`, `http-custom.ts`. Carregamento dinâmico via `import()` em registry indexado por `manifest.id`.

### 3.2 Princípios de fronteira

- UI ↔ Main ↔ Engine: três camadas, três responsabilidades. Engine testável sem Electron. UI substituível sem mexer no engine. Main é só plumbing.
- Cada módulo (connector, parser, pipeline stage) responde a uma pergunta única e expõe interface mínima. Tamanhos pequenos por design — quando algo cresce, é sinal para dividir.

---

## 4. Modelo de dados

### 4.1 Entidades

```
Conversation            — conversa real importada (matéria-prima)
  id, title, source_format, raw_path,
  parsed_turns(JSON: [{speaker, text, ts?, confidence?}]),
  parse_strategy('structured-json'|'structured-csv'|'pattern-<name>'|'llm-assisted'),
  parse_warnings(JSON), parsed_by_model?, created_at

TestCase                — abstração extraída (intent + persona + critérios)
  id, conversation_id?, title,
  intent(text),
  persona_profile(JSON),
  persona_system_prompt(text),
  success_criteria(JSON: [{id, description, required}]),
  max_turns, extraction_metadata(JSON), created_at

TargetAgent             — o agente sob teste
  id, name, version_tag,
  http_config(JSON: ver §7),
  auth_config(JSON: ver §7.3),
  notes, created_at

ConnectorConfig         — instância configurada de conector LLM
  id, type('anthropic'|'http-custom'|...), name,
  settings(JSON: model, baseUrl, params),
  secret_refs(JSON: { key → keychain_label }),
  created_at

RunConfig               — receita reutilizável de execução
  id, name,
  target_agent_id,
  persona_connector_id, persona_model_override?,
  judge_connector_id, judge_model_override?,
  extract_connector_id, extract_model_override?

Run                     — uma execução (batch de 1..N casos)
  id, name,
  config_snapshot(JSON, IMUTÁVEL),
  target_agent_snapshot(JSON, IMUTÁVEL),
  case_ids(JSON), status, started_at, finished_at,
  stats(JSON: pass_rate, tokens_in, tokens_out, latency_avg)

CaseRun                 — execução de um TestCase dentro de um Run
  id, run_id, case_id, status, started_at, finished_at,
  transcript(JSON: [{role: 'persona'|'target',
                     text, model?, tokens?, latency_ms?}]),
  end_reason('resolved_satisfied'|'gave_up'|'max_turns'|
             'target_error'|'target_looping'|'persona_error'|'cancelled'),
  judge_result(JSON: per-criterion + overall + reasoning + flags),
  overall_pass, score, error?(JSON)
```

### 4.2 Decisões importantes

- **Snapshots imutáveis no Run** (`config_snapshot`, `target_agent_snapshot`): garantem que Runs antigos continuam interpretáveis mesmo se a config mudar depois. Crucial para histórico de regressão.
- **JSON blobs para estruturas aninhadas** (transcript, persona_profile, success_criteria): nunca há `JOIN` em "turn 3 da conversa", então o custo de normalizar não compensa.
- **Migração simples:** tabela `_migrations` com lista de scripts SQL em ordem; roda no `app.ready`. Sem framework pesado.
- **A/B compare não é entidade nova:** é uma view sobre dois Runs com interseção de `case_ids`.
- **Índices:** `case_run(run_id)`, `case_run(case_id)`, `run(status)`, `test_case(conversation_id)`.

---

## 5. Ingestão de conversas

### 5.1 Modos de entrada

1. **File upload** — `.csv`, `.json`, `.jsonl`, `.txt`, `.md` (drag & drop).
2. **Paste raw** — usuário cola texto qualquer no editor.
3. (Futuro) **Pull from URL** — não no MVP.

### 5.2 Pipeline de parsing

```
┌──────────────┐  detect  ┌──────────────────┐  parse  ┌─────────────┐
│ raw_input    ├─────────►│ format_strategy  ├────────►│ canonical   │
│ (text/bytes) │          │  • structured    │         │   turns[]   │
└──────────────┘          │  • llm_assisted  │         └─────────────┘
```

**Etapa 1 — Heurística (sem LLM, instantâneo):**

| Sinal | Decisão |
|------|---------|
| JSON array com `{role|speaker|sender}` + `{content|text|message}` | `structured-json` |
| CSV com cabeçalhos reconhecidos (speaker/role/from + text/content) | `structured-csv` |
| WhatsApp export pattern `[DD/MM/YY, HH:MM] Nome: msg` | `pattern-whatsapp` |
| Slack/Discord/Intercom/Zendesk exports | patterns registrados |
| Nada bate | `llm-assisted` |

**Etapa 2 — LLM-assisted parser (quando heurística falha):**

```ts
ParserLLM(raw_text) → {
  turns: [{ speaker: 'customer'|'agent'|'system'|'unknown',
            text: string,
            ts?: ISODateString,
            confidence: number }],
  detected_format: string,        // descrição em linguagem natural
  warnings: string[],
}
```

Saída em JSON estruturado (tool use). Prompt instrui: identificar todos os turnos, classificar speaker, preservar texto exato (só normaliza whitespace), sinalizar timestamps, marcar incertezas com `confidence < 0.7`.

### 5.3 UI: revisão pós-parse

Sempre que `detected_format = llm-assisted` OU existir turno com `confidence < 0.8`, abre painel de revisão com:

- Resumo de formato detectado + contagem de warnings.
- Lista de turnos com botão por turno para trocar speaker (`↔ flip`) ou fixar manualmente.
- Botão "Re-parse with hint" — usuário escreve dica em linguagem natural ("Carlos é sempre o agente") e roda de novo.

Preview de tokens é mostrado antes de qualquer chamada ao parser LLM.

---

## 6. Pipeline: extract → simulate → judge

### 6.1 Stage 1 — Extract (uma vez por conversa → TestCase)

`ExtractorLLM(conversation_turns) → TestCase` em JSON estruturado:

```json
{
  "intent": "frase curta sobre o que o cliente quer",
  "persona_profile": {
    "tone": "...",
    "knowledge_level": "...",
    "emotional_state": "...",
    "domain_context": "..."
  },
  "persona_system_prompt": "prompt completo pronto pra rodar a simulação",
  "success_criteria": [
    { "id": "c1", "description": "Agente confirmou número do pedido", "required": true }
  ],
  "suggested_max_turns": 12
}
```

**Princípio crítico:** o extrator captura *o que o cliente queria*, não *o caminho que o agente original tomou*. Prompt instrui explicitamente "ignore a resolução, foque na intenção e no estado do cliente".

Output é um **draft editável**. Usuário pode refinar à mão antes de virar TestCase definitivo. Re-extract regenera com hint opcional ("dê mais peso ao tom emocional").

### 6.2 Stage 2 — Simulate (loop persona ↔ target)

```
turn = 0
history = []
loop:
  if turn == 0:
    persona_msg = PersonaLLM.open(persona_system_prompt, intent)
  else:
    persona_out = PersonaLLM.respond(persona_system_prompt, history)
    persona_msg, persona_state = persona_out.message, persona_out.state
    if persona_state in {satisfied, gave_up}: break (end_reason)
  append(history, {role: 'persona', text: persona_msg})
  emit(IPC event)

  target_reply = TargetAgent.send(history)
  append(history, {role: 'target', text: target_reply})
  emit(IPC event)

  turn += 1
  if turn >= max_turns: break (max_turns_reached)
```

Persona retorna saída estruturada por turno:

```json
{ "message": "...", "state": "continue"|"satisfied"|"gave_up", "state_reason": "..." }
```

- Apenas `message` vai pro target.
- `state` é metadado interno, não vaza pro target nem pro juiz.
- **Detecção de loop barata:** duas falas consecutivas do target com similaridade > limiar → encerra com `target_looping`. Evita queimar tokens em loops degenerados.

### 6.3 Stage 3 — Judge

`JudgeLLM(transcript_visivel, intent, success_criteria) → JudgeResult`:

```json
{
  "criteria": [
    { "id": "c1", "passed": true, "evidence": "turn 4: 'Confirmo seu pedido #1234...'" },
    { "id": "c2", "passed": false, "evidence": "agente não ofereceu reembolso" }
  ],
  "overall_pass": false,
  "score": 0.6,
  "reasoning": "...",
  "flags": ["off_topic"]
}
```

Juiz **não vê o `state` interno da persona** — apenas a transcrição visível. Garante objetividade.

### 6.4 Batch & paralelismo

- Bateria = loop sobre `case_ids` com concorrência limitada (default 3, configurável).
- Cada `CaseRun` é independente; falha de um não derruba os outros.
- Progresso agregado + status por caso via IPC stream.

### 6.5 Streaming para a UI

Engine emite no canal IPC `run:event` a cada milestone:
- `case:start`, `turn` (persona ou target completo), `case:judged`, `run:progress`, `run:done`.
- Renderer exibe transcrição turno-a-turno em tempo real.

---

## 7. Conectores LLM e Target Agent HTTP

### 7.1 Interface `LLMConnector`

```ts
// engine/connectors/types.ts
export type Role = 'system' | 'user' | 'assistant';
export type Message = { role: Role; content: string };

export type ChatOptions = {
  model: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: 'text' | { type: 'json_schema'; schema: JSONSchema };
  signal?: AbortSignal;
};

export type ChatResult = {
  text: string;
  parsed?: unknown;                  // se responseFormat = json_schema
  usage?: { inputTokens: number; outputTokens: number };
  latencyMs: number;
  raw?: unknown;
};

export interface LLMConnector {
  chat(messages: Message[], opts: ChatOptions): Promise<ChatResult>;
}

export interface ConnectorPlugin {
  manifest: {
    id: string;                      // 'anthropic', 'http-custom', ...
    displayName: string;
    settingsSchema: JSONSchema;      // gera o formulário da UI
    capabilities: { jsonSchema: boolean; streaming: boolean };
  };
  create(settings: unknown, secrets: SecretReader): LLMConnector;
}
```

**Registry:** boot faz `import()` de cada `connectors/*.ts`, indexa por `manifest.id`. Marketplace futuro = dropar arquivo no diretório.

### 7.2 Conectores no MVP

- **`anthropic`** — usa `@anthropic-ai/sdk`. Mapeia `responseFormat: json_schema` para tool use com uma tool sintética cujo `input_schema` é o schema requisitado. Garante saída parseável.
- **`http-custom`** — para qualquer LLM exposto via HTTP (incluindo proxies OpenAI-compat ou custom):
  - `url`, `method`, `headers` (suporta `{{secret:...}}`)
  - `bodyTemplate` (string JSON com `{{messages}}`, `{{system}}`, `{{model}}`)
  - `responseTextPath` (JSONPath)
  - `jsonSchemaStrategy`: `prompt` | `openai_response_format` | `none`
  - **`auth_config`** (ver §7.3)

### 7.3 Autenticação (HTTP first-class)

Headers crus com `{{secret:}}` continuam disponíveis como escape hatch. O caminho recomendado é um bloco `auth_config` tipado, idêntico no `TargetAgent` e no `http-custom` connector:

```ts
type AuthConfig =
  | { type: 'none' }
  | { type: 'bearer'; token_secret_ref: string }
  | { type: 'basic'; username: string; password_secret_ref: string }
  | { type: 'api_key';
      placement: 'header' | 'query';
      name: string;
      value_secret_ref: string }
  | { type: 'oauth2_client_credentials';
      token_url: string;
      client_id: string;
      client_secret_secret_ref: string;
      scope?: string;
      audience?: string;
      extra_params?: Record<string, string>;
      send_as: 'basic_header' | 'body_form' }
  | { type: 'oauth2_password';
      token_url: string;
      client_id: string;
      client_secret_secret_ref?: string;
      username: string;
      password_secret_ref: string;
      scope?: string }
  | { type: 'custom_header';
      header_name: string;
      value_template: string };          // suporta {{secret:...}}
```

**`AuthResolver` em runtime:**

1. `bearer`/`basic`/`api_key`/`custom_header`: resolve secret de keytar, injeta no header/query, sem cache.
2. `oauth2_*`:
   - Cache key = sha(`token_url + client_id + scope + audience`).
   - Cache hit válido (expires_at > now + 60s) → reusa.
   - Cache miss: POST ao token endpoint, parse `access_token` + `expires_in`, guarda **apenas em memória** (nunca em disco).
   - TTL = `expires_in - 60s` (buffer).
   - Cache compartilhado entre CaseRuns do mesmo Run.
   - Falha de refresh → erro fatal do CaseRun (não silencia).

### 7.4 TargetAgent HTTP config

```ts
type TargetHttpConfig = {
  url: string;
  method: 'POST' | 'GET';
  headers: Record<string, string>;       // suporta {{secret:name}}

  // Como a API rastreia estado da conversa
  sessionMode: 'stateless' | 'session_id' | 'full_history';

  bodyTemplate: string;                  // JSON template
  // Placeholders:
  //   {{user_message}}   última fala do persona
  //   {{messages}}       histórico completo (full_history)
  //   {{session_id}}     gerado por CaseRun (session_id)

  responseTextPath: string;              // JSONPath p/ extrair resposta
  responseErrorPath?: string;            // opcional

  timeoutMs: number;                     // default 30_000
  retries: number;                       // default 1
  retryOnStatuses: number[];             // default [429, 502, 503, 504]
};
```

### 7.5 Templating

- **Engine de template minimalista, não-Turing-completo:** apenas `{{var}}` substitution. Sem loops/conditionals. Previsível e seguro.
- **JSON-safe:** valores inseridos em posição de string JSON são escapados automaticamente; em posição de array (ex.: `"messages": {{messages}}`) são serializados como JSON estruturado. Parser distingue pelo contexto sintático no template.
- **Placeholders desconhecidos rejeitam validação** — não há substituição silenciosa por string vazia.

### 7.5b Precedência auth × headers

Quando `auth_config` e `headers` definem o mesmo header (tipicamente `Authorization`):

1. `auth_config` é resolvido primeiro e produz headers/query.
2. `headers` definidos manualmente são aplicados depois, **sobrescrevendo** chaves de mesmo nome.
3. UI mostra aviso explícito quando detecta conflito (`auth_config = bearer` + header manual `Authorization`).

A intenção: `auth_config` é o caminho recomendado; headers manuais existem como escape hatch e ganham precedência por serem mais específicos à intenção do usuário.

### 7.6 Redaction

- Qualquer valor proveniente de auth (token bruto, client_secret, password) é substituído por `«redacted:<auth-type>»` antes de qualquer persist/emit IPC.
- Header `Authorization` nunca é serializado em transcripts/logs, mesmo em modo debug.

### 7.7 Smoke test no setup

Wizard do TargetAgent tem passos: **HTTP request → Auth → Smoke test → Map response**.

- "Test fetch token" valida o auth isolado antes do smoke test.
- Smoke test envia um turno hardcoded `"olá, teste"`, mostra timeline (token call + agent call), e oferece um **picker visual de JSONPath** sobre o JSON retornado para preencher `responseTextPath`.
- Salvamento desbloqueado apenas após smoke test verde.

Mesmo fluxo para `http-custom` connector — "Validate" envia um `chat([{role:'user', content:'ping'}])` com `maxTokens: 5`.

---

## 8. UI/UX

### 8.1 Estrutura

Sidebar plana com 6 áreas: **Cases | Agents | Connectors | Runs | Compare | Settings**. Sem submenus profundos.

### 8.2 Fluxos principais

**Importar e extrair:**
1. Cases → "+ Import" → seleciona arquivo ou cola texto.
2. Parser detecta formato; revisão pós-parse se necessário (§5.3).
3. Conversation parseada vira disponível para extração.
4. Extract roda 1 LLM call por conversa → abre painel de revisão do TestCase (intent, persona profile, system prompt, criteria, max_turns), tudo editável.
5. `[Save as Case]` `[Re-extract with hint]` `[Discard]`.

Mesma Conversation pode gerar múltiplos Cases (ênfases diferentes).

**Configurar TargetAgent (wizard 4 passos):**
1. HTTP request (URL, method, headers, sessionMode, bodyTemplate com syntax highlight).
2. Auth (formulário tipado por `AuthConfig.type`).
3. Smoke test (com Test fetch token quando aplicável).
4. Map response (JSONPath picker visual).

**Configurar Connector:**
- Picker de tipo → form auto-gerado pelo `settingsSchema` do plugin → botão "Validate".

**Run (single ou batch):**
- Pick: target agent, persona conn+model, judge conn+model, extractor conn+model.
- Pick: 1+ cases (filtros por tag/data).
- Preview de tokens & custo estimado (max_turns × tamanho médio).
- `[Run]` → tela LIVE com lista de casos à esquerda e transcrição do caso ativo à direita; click em case in-flight troca o painel direito.

**Inspecionar resultado:**
- Header com pass/fail, score, tokens, latência, n turnos.
- Transcrição alinhada persona/target.
- Judge result colapsível (per-criterion com evidência citada + reasoning + flags).
- Ações: `[Re-run this case]` (cria novo Run de 1 caso), `[Edit case]`, `[Export]`.

**Compare A/B:**
- Pick Run A + Run B.
- Diff table dos cases em comum: pass A/B, score A/B, Δ.
- Click row → split-view dos dois transcripts lado a lado.

### 8.3 Princípios transversais

- Sem spinners cegos: toda operação > 1s tem progresso textual ou stream.
- Cancelar sempre visível durante runs.
- Estimativa de custo antes de bateria.
- Dark mode default.
- Empty states com CTA ("No cases yet" → botão Import).
- Command palette ⌘K com ações principais ("New Run", "Open Case", "Import").

---

## 9. Erros & política operacional

### 9.1 Modelo de erros

Operações do engine retornam `Result<T, EngineError>`. `EngineError` é discriminada por `category`. Sem `throw` cross-layer — só nas fronteiras (IPC handler converte para erro tipado).

```ts
type EngineError =
  | { category: 'connector_auth';       provider: string; detail: string }
  | { category: 'connector_rate_limit'; provider: string; retryAfterMs?: number }
  | { category: 'connector_timeout';    provider: string }
  | { category: 'connector_response';   provider: string; raw?: unknown }
  | { category: 'target_http';          status: number; body?: string }
  | { category: 'target_timeout' }
  | { category: 'target_response_path'; path: string; payload: unknown }
  | { category: 'parse_input';          reason: string; line?: number }
  | { category: 'config_invalid';       field: string; reason: string }
  | { category: 'cancelled' }
  | { category: 'internal';             stack?: string };
```

### 9.2 Retry & isolamento de falhas

| Origem | Retry | Política |
|--------|-------|---------|
| Target HTTP 5xx/429 | sim | `retries` configurável, backoff exponencial (250ms → 1s → 4s, jitter) |
| Target HTTP 4xx (≠429) | não | erro do usuário/config |
| Target timeout | sim, 1× | timeout segundo aumentado 1.5× |
| Connector rate limit | sim | respeita `retryAfterMs`; max 3× |
| Connector timeout | sim, 1× | |
| Connector parse fail | não | regra determinística, retry esconde bug |
| Auth fetch (OAuth) | sim, 2× | rate-limit do token endpoint é comum |
| Persona loop / repetição | n/a | encerra case com `target_looping` |

**Isolamento em batch:**
- Falha de 1 case → marca `case_run.status = 'error'`, continua os outros.
- Falha de auth/config sistêmica → aborta o Run inteiro (cases queued viram `cancelled`).
- Heurística: 2 cases consecutivos falhando com mesma `category` no mesmo connector → aborta.

### 9.3 Cancelamento

- Todo `chat()`, `targetSend()` e o loop de simulate recebem `AbortSignal`.
- "Cancel" na UI → main propaga signal → in-flight requests abortam → cases queued viram `cancelled`.
- Run com status `partial` preserva cases já completados.

### 9.4 Determinismo

- `temperature` configurável por papel. Defaults: persona 0.7, judge 0.0, extractor 0.2.
- `seed` exposto quando o provider suporta.
- `case_run` registra `model`, `temperature`, `seed?` por turno para rastreabilidade. Reprodutibilidade total não é prometida.

### 9.5 Observabilidade local

- `CaseRun.transcript` já é log estruturado por turno (model, tokens, latency_ms).
- Log da aplicação separado, rotativo, em `userData/logs/engine.log` (JSON-lines, level configurável). Redaction antes do write.
- View "Diagnostics" em Settings: tail do log + botão "Export run as bundle" (zip com transcript + config_snapshot + log do período).

---

## 10. Estratégia de testes

### 10.1 Camadas

**Unit — engine puro (Vitest):**
- `connectors/anthropic.ts` com mock do SDK: mapping de `responseFormat: json_schema`, tradução de erros.
- `connectors/http-custom.ts` com `nock`/`msw`: templating, JSONPath, integração com auth resolver.
- `auth-resolver.ts`: cache hit/miss, refresh, redaction.
- `templating.ts`: escape JSON-safe, posições string vs array, rejeição de placeholders desconhecidos.
- `parsers/heuristic.ts`: cada padrão (WhatsApp, Slack, etc) com fixture.
- `pipeline/judge.ts`: transcripts fixos, asserts sobre saída do juiz mockado.

**Integration — engine end-to-end com servers de mentira:**
- `msw` simula provider Anthropic, OAuth token endpoint, target agent.
- Roda `simulate(...)` completo com respostas pré-gravadas.
- Cobre: `full_history`, `session_id`, batch concorrente, retry/backoff, cancelamento, loop detection.

**Contract — connectors reais (opt-in, slow):**
- Suite separada, chama Anthropic real com `max_tokens=10`. CI manual / pre-release.
- Detecta mudanças de API do provider.
- Skip por default em `pnpm test`.

**UI — Playwright + Electron:**
- 3–5 smoke flows: importar fixture → extrair → criar run com engine mockado → ver transcript live → inspecionar resultado.

### 10.2 Fixtures & golden files

- `engine/__fixtures__/conversations/` — exports reais redactados (5–10 conversas de domínios distintos).
- `engine/__fixtures__/extracted_cases/` — outputs esperados do extrator, pareados. Golden tests do prompt: mudou? PR review obrigatório.
- `engine/__fixtures__/transcripts/` — transcripts pré-gravados para testes do juiz.

---

## 11. Estrutura de pastas (referência)

```
trainai/
├── src/
│   ├── renderer/          # React + TS
│   │   ├── views/
│   │   ├── components/
│   │   └── ipc/           # client tipado
│   ├── main/              # Electron main process
│   │   ├── index.ts
│   │   ├── ipc/           # handlers
│   │   ├── db/            # better-sqlite3 + migrations
│   │   └── secrets/       # keytar wrapper
│   └── engine/            # módulo TS isolado, Electron-agnostic
│       ├── interfaces.ts
│       ├── orchestrator.ts
│       ├── pipeline/
│       │   ├── extract.ts
│       │   ├── simulate.ts
│       │   └── judge.ts
│       ├── connectors/
│       │   ├── types.ts
│       │   ├── registry.ts
│       │   ├── anthropic.ts
│       │   └── http-custom.ts
│       ├── target/
│       │   ├── client.ts
│       │   └── templating.ts
│       ├── auth/
│       │   └── resolver.ts
│       ├── parsers/
│       │   ├── heuristic.ts
│       │   └── llm-assisted.ts
│       └── __fixtures__/
├── tests/
│   ├── integration/
│   └── ui/                # Playwright
├── docs/
│   └── superpowers/specs/
└── package.json
```

---

## 12. Open questions / Future work

- **Nome do produto.** "TrainAI" é o nome do diretório; renomear ou confirmar antes do release.
- **Auto-update.** Electron-updater post-MVP, com signing.
- **Importação de conversation a partir de URL** (curl-like).
- **Streaming token-a-token** dentro de turnos (atualmente turno-completo).
- **Marketplace de connectors com install por UI** (atualmente: dropar arquivo).
- **Biblioteca curada de personas/criteria** para casos comuns.
- **Anotações humanas em transcripts** (highlight + comentário) para revisão colaborativa futura.
- **Export de relatórios** (HTML/PDF) — útil mesmo no MVP? Talvez adicionar como gancho mas não implementar.
