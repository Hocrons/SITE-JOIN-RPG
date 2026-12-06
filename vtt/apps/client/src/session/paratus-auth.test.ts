import { describe, expect, it } from 'vitest';
import { isAllowedOrigin, parseHandoff } from './paratus-auth';

describe('Paratus hand-off', () => {
  it('accepts only configured origins', () => {
    expect(isAllowedOrigin('https://site.example', ['https://site.example'])).toBe(true);
    expect(isAllowedOrigin('https://evil.example', ['https://site.example'])).toBe(false);
    expect(isAllowedOrigin('https://site.example', [])).toBe(false);
  });
  it('parses only well-formed messages', () => {
    expect(parseHandoff({ type: 'paratus-vtt-auth', accessToken: 'a.b.c', mesaId: 'm' })).toEqual({ accessToken: 'a.b.c', mesaId: 'm' });
    expect(parseHandoff({ type: 'other', accessToken: 'x', mesaId: 'm' })).toBeNull();
    expect(parseHandoff({ type: 'paratus-vtt-auth', accessToken: 1, mesaId: 'm' })).toBeNull();
    expect(parseHandoff({ type: 'paratus-vtt-auth', accessToken: 'x'.repeat(9000), mesaId: 'm' })).toBeNull();
    expect(parseHandoff(null)).toBeNull();
  });
});
