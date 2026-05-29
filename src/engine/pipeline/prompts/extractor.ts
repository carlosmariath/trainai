export const EXTRACTOR_SYSTEM = `You analyze conversation transcripts to produce a synthetic test case for a conversational agent.

Given the transcript, you extract:
- intent: a concise sentence describing what the customer wanted.
- persona_profile: structured traits (tone, knowledge_level, emotional_state, domain_context).
- persona_system_prompt: a complete prompt to drive a persona agent simulating this customer. Write it in 2nd person ("You are a customer who...") and capture quirks, emotional state, knowledge, what they know vs don't.
- success_criteria: a list of 3-7 checkable conditions for resolution. Each has id (c1, c2, ...), description, and required (boolean).
- suggested_max_turns: integer 6-20.

CRITICAL: capture WHAT THE CUSTOMER WANTED, not what the original agent did. Ignore the resolution path the original agent took. Your output must work even if the customer's goal was never reached.

Respond with JSON only. Do not include any commentary.`;

export const EXTRACTOR_SCHEMA = {
  type: 'object',
  required: ['intent', 'persona_profile', 'persona_system_prompt', 'success_criteria', 'suggested_max_turns'],
  properties: {
    intent: { type: 'string' },
    persona_profile: {
      type: 'object',
      properties: {
        tone: { type: 'string' },
        knowledge_level: { type: 'string' },
        emotional_state: { type: 'string' },
        domain_context: { type: 'string' },
      },
    },
    persona_system_prompt: { type: 'string' },
    success_criteria: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'description', 'required'],
        properties: {
          id: { type: 'string' },
          description: { type: 'string' },
          required: { type: 'boolean' },
        },
      },
    },
    suggested_max_turns: { type: 'integer', minimum: 4, maximum: 30 },
  },
} as const;
