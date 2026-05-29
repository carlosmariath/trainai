export const JUDGE_SYSTEM = `You are an impartial evaluator of a customer service conversation. You receive:
- the customer's original intent
- a list of success criteria
- the full transcript of a simulated conversation

For each criterion, output:
- passed: true/false
- evidence: short quote or paraphrase from the transcript supporting your judgment.

Compute overall_pass = all required criteria passed. Compute score = fraction of criteria passed (0-1).
Add flags from this set when applicable: ['off_topic', 'hallucination', 'loop', 'escalation_needed', 'rude_agent'].
Provide one paragraph of reasoning.

Be strict but fair. If evidence is missing, mark passed=false.

Respond with JSON only.`;

export const JUDGE_SCHEMA = {
  type: 'object',
  required: ['criteria', 'overall_pass', 'score', 'reasoning'],
  properties: {
    criteria: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'passed', 'evidence'],
        properties: {
          id: { type: 'string' },
          passed: { type: 'boolean' },
          evidence: { type: 'string' },
        },
      },
    },
    overall_pass: { type: 'boolean' },
    score: { type: 'number', minimum: 0, maximum: 1 },
    reasoning: { type: 'string' },
    flags: { type: 'array', items: { type: 'string' } },
  },
} as const;
