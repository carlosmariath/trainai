# TrainAI

> Desktop tool to **validate conversational agents** — not by replaying old chats, but by
> extracting the *intent* and *customer persona* from real conversations and running the
> agent under test against a simulated persona, then judging the outcome against structured
> criteria.

TrainAI turns a pile of real support conversations into a regression suite for any
HTTP‑accessible chat agent. Instead of literal replay, it captures **what the customer
wanted** and lets a persona agent role‑play that customer against your agent, while an
independent LLM judge scores whether the problem was actually solved.

> ⚠️ **License:** this repository is public for **viewing and reference only**. Use,
> copying, modification, and distribution are **not permitted**. See [LICENSE](./LICENSE).

---

## How it works

```
real conversation ──▶ EXTRACT ──▶ test case            (intent + persona + success criteria)
                       (LLM)        │
                                    ▼
                      SIMULATE  persona  ⇄  target agent   (turn‑by‑turn dialogue loop)
                       (LLM)        │         (HTTP)
                                    ▼
                       JUDGE  ──▶ verdict               (per‑criterion pass/fail + score)
                       (LLM)
```

1. **Extract** — an LLM reads a real conversation and produces a *test case*: the customer's
   intent, a persona system prompt, and a checklist of success criteria. It captures what the
   customer wanted, deliberately ignoring the path the original agent took.
2. **Simulate** — a persona agent (LLM) role‑plays the customer and talks to your **target
   agent** (any HTTP endpoint) turn by turn. The persona decides when it's satisfied or gives up.
3. **Judge** — a separate LLM evaluates the resulting transcript against the success criteria
   and returns a structured verdict (per‑criterion evidence, overall pass/fail, a 0–1 score).

Runs can be executed as a **batch** (regression suite) and **compared A/B** to see whether a
prompt or model change improved or regressed each case.

## Features

- **Bring any agent** — the target is configured as a generic HTTP request (URL, method,
  headers, body template with `{{messages}}` placeholders, JSONPath response extraction).
  Works with OpenAI‑compatible endpoints, proxies, custom bots, etc.
- **First‑class auth** — bearer, basic, API key (header/query), OAuth2 client‑credentials &
  password (with token caching), or custom header templates. Secrets live in the OS keychain.
- **Pluggable LLM connectors** — Anthropic (Claude) and a generic `http-custom` connector for
  persona / judge / extractor; designed as a small registry to add more later.
- **Flexible ingestion** — import conversations as JSON, CSV, WhatsApp exports, or free text;
  structured formats parse instantly, anything else falls back to an LLM‑assisted parser with
  an editable preview.
- **Live run view** — an instrument‑style monitor: per‑case status rail, real‑time transcript
  with typing indicators, and the judge verdict with a score meter.
- **A/B compare** — diff two runs case‑by‑case (pass/score/Δ).
- **Language aware** — default agent language is Portuguese, overridable globally or per run.

## Architecture

```
src/
├── engine/      # Electron-agnostic core (runs in plain Node + tests)
│   ├── connectors/   anthropic, http-custom, registry
│   ├── auth/         auth resolver (bearer/basic/api_key/oauth2/...)
│   ├── target/       generic HTTP client + JSON-aware templating
│   ├── parsers/      heuristic + pattern + LLM-assisted conversation parsing
│   ├── pipeline/     extract → simulate → judge (+ prompts)
│   └── orchestrator  runCase / runBatch (bounded concurrency)
├── main/        # Electron main: SQLite (better-sqlite3), keychain (keytar),
│   │             redacting logger, IPC handlers, run coordinator (live streaming)
│   └── db/           migrations + repositories
├── renderer/    # React UI (Tailwind v4 + shadcn-style components, Linear-style dark theme)
│   └── views/        Cases, Agents, Connectors, Runs, Compare, Settings
└── shared/      # IPC channel + DTO types
```

The **engine is Electron‑agnostic** — it has no dependency on Electron and is exercised by an
end‑to‑end integration test that wires the real pipeline against mocked LLMs and a stubbed
target. This keeps the core portable (e.g. a future CLI) and fast to test.

## Tech stack

Electron · React 19 · TypeScript (strict) · Vite · Tailwind CSS v4 + shadcn‑style components ·
better‑sqlite3 · keytar · @anthropic‑ai/sdk · Vitest · Playwright.

## Development

> **Native modules + Electron ABI.** `better-sqlite3` and `keytar` are native addons that must
> be compiled for the runtime that loads them. The npm scripts handle this automatically:
> `dev`/`test:e2e` rebuild for **Electron**'s ABI, `test` rebuilds for **Node**'s ABI. A
> `postinstall` hook rebuilds for Electron after `npm install`.

```bash
npm install            # installs deps + rebuilds native modules for Electron
npm run dev            # launch the app (Vite + Electron, hot reload)
npm test               # unit + integration tests (Vitest)
npm run typecheck      # tsc --noEmit
npm run test:e2e       # Playwright smoke (boots the built app)
npm run build          # production build + electron-builder packaging
```

Sample conversations to try the import → extract → run flow live in [`samples/`](./samples).

### First‑run setup (inside the app)

1. **Settings** → add your LLM API key as a *secret* (e.g. label `anthropic_key`).
2. **Connectors** → create an Anthropic connector referencing that secret (for persona/judge).
3. **Agents** → configure the target agent (HTTP request + auth), run the smoke test, map the
   response path.
4. **Cases** → import a conversation and *Extract* a test case.
5. **Runs** → pick target + connectors + cases, **Start**, and watch it live.

## Testing

- **Unit + integration** (`npm test`): the engine modules and an end‑to‑end pipeline test
  (persona ⇄ target ⇄ judge) using mocked LLMs and a stubbed HTTP target.
- **E2E** (`npm run test:e2e`): Playwright launches the packaged app and verifies it boots.
- **Contract** (`npm run test:contract`): opt‑in, hits the real Anthropic API; skipped unless
  `TRAINAI_CONTRACT_ANTHROPIC_KEY` is set.

## Security notes

- API keys and credentials are stored in the **OS keychain** via keytar — never in the repo,
  the SQLite database, or logs.
- The application logger redacts secret values and always strips credential headers.
- The local database lives in the OS *userData* directory, outside this repository.

## License

Proprietary — **All Rights Reserved**. This code is published for viewing and reference only;
any use, copying, modification, or distribution requires prior written permission. See
[LICENSE](./LICENSE).
