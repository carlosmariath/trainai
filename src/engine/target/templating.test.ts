import { describe, it, expect } from 'vitest';
import { renderTemplate } from './templating';

describe('renderTemplate', () => {
  it('substitutes string placeholder JSON-escaped', () => {
    const out = renderTemplate('{"msg": "{{user_message}}"}', {
      user_message: 'hello "world"',
    });
    expect(JSON.parse(out)).toEqual({ msg: 'hello "world"' });
  });

  it('substitutes structural placeholder as JSON', () => {
    const messages = [{ role: 'user', content: 'hi' }];
    const out = renderTemplate('{"messages": {{messages}}}', { messages });
    expect(JSON.parse(out)).toEqual({ messages });
  });

  it('throws on unknown placeholder', () => {
    expect(() => renderTemplate('{"x": "{{ghost}}"}', {})).toThrow(/ghost/);
  });

  it('allows multiple placeholders', () => {
    const out = renderTemplate('{"a":"{{x}}","b":"{{y}}"}', { x: '1', y: '2' });
    expect(JSON.parse(out)).toEqual({ a: '1', b: '2' });
  });

  it('renders headers map placeholders too', () => {
    const out = renderTemplate('Bearer {{secret_token}}', { secret_token: 'abc' });
    expect(out).toBe('Bearer abc');
  });
});
