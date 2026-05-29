export const PERSONA_TURN_SCHEMA = {
  type: 'object',
  required: ['message', 'state'],
  properties: {
    message: { type: 'string' },
    state: { type: 'string', enum: ['continue', 'satisfied', 'gave_up'] },
    state_reason: { type: 'string' },
  },
} as const;

export const PERSONA_INSTRUCTIONS_SUFFIX = `
ROLE INSTRUCTIONS:
- Speak only as the customer described above.
- Respond as a real person would — react naturally to what the agent says.
- Set state = 'satisfied' if your goal was reached.
- Set state = 'gave_up' if the agent is unhelpful, off-topic, or you've tried enough.
- Otherwise state = 'continue'.
- 'message' is what you actually say to the agent. Do NOT mention your internal state.
Respond as JSON only.`;
