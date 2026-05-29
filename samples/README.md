# Massas de dados para teste

Conversas de exemplo para exercitar o fluxo de importação → parse → extração → run.
Cada arquivo cobre um caminho diferente do parser:

| Arquivo | Formato | Caminho do parser |
|---|---|---|
| `conversations/reembolso-estruturado.json` | JSON `[{role, content}]` | `structured-json` (sem LLM) |
| `conversations/cancelamento-plano.csv` | CSV `speaker,text` | `structured-csv` (sem LLM) |
| `conversations/whatsapp-entrega.txt` | Export do WhatsApp | `pattern-whatsapp` (sem LLM) |
| `conversations/livre-troca-tamanho.txt` | Texto livre (resumo de ligação) | `llm-assisted` (usa connector) |

Os três primeiros são parseados sem precisar de connector. O texto livre exige um
connector LLM configurado (ele cai no caminho `llm-assisted`).

## Como usar

1. Abra a aba **Cases → + Import**.
2. Modo **File** (carregue o arquivo) ou **Paste** (cole o conteúdo).
3. Clique **Parse**, revise os turnos no preview (ajuste o speaker se necessário),
   **Save conversation**.
4. Na lista de conversas, clique **Extract case** para gerar o caso de teste (intenção
   + persona + critérios) via LLM.
