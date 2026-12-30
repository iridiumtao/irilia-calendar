/// <reference types="node" />
import { randomUUID } from 'node:crypto';
import { formatInviteCode, inviteCodeFrom, normalizeInviteCode } from './inviteCode';

describe('invite codes', () => {
  it('makes 10 readable characters from the random bytes of a UUID', () => {
    expect(inviteCodeFrom('00010203-0405-4fff-bfff-1f3f0a0bffff')).toBe('TavsFBnnAN');
    expect(inviteCodeFrom('ffffffff-ffff-4000-8000-ffffffff0000')).toBe('ViSindfMSd');
  });

  it('does not depend on the fixed version and variant bits', () => {
    expect(inviteCodeFrom('00010203-0405-4aaa-8aaa-1f3f0a0b0000')).toBe(
      inviteCodeFrom('00010203-0405-4bbb-9bbb-1f3f0a0b1111'),
    );
  });

  it('never uses characters that look alike', () => {
    const used = new Set(Array.from({ length: 2000 }, () => inviteCodeFrom(randomUUID())).join(''));
    expect([...used].sort().join('')).toBe('23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz');
  });

  it('refuses anything that is not a UUID', () => {
    expect(() => inviteCodeFrom('')).toThrow();
    expect(() => inviteCodeFrom('not-a-uuid')).toThrow();
  });

  it('shows the code in two groups, and reads it back', () => {
    expect(formatInviteCode('K7mQ29xRTb')).toBe('K7mQ2-9xRTb');
    expect(normalizeInviteCode(formatInviteCode('K7mQ29xRTb'))).toBe('K7mQ29xRTb');
  });

  it('forgives spaces, dashes and full-width text, but keeps capital and small letters apart', () => {
    expect(normalizeInviteCode(' K7mQ2 9xRTb\n')).toBe('K7mQ29xRTb');
    expect(normalizeInviteCode('K7mQ2–9xRTb')).toBe('K7mQ29xRTb');
    expect(normalizeInviteCode('Ｋ７ｍＱ２－９ｘＲＴｂ')).toBe('K7mQ29xRTb');
    expect(normalizeInviteCode('k7mq29xrtb')).toBe('k7mq29xrtb');
  });

  it('is null for text that cannot be a code', () => {
    const looksAlike = ['0', '1', 'I', 'O', 'l'].map((c) => `K7mQ29xRT${c}`);
    for (const text of ['', 'K7mQ2', 'K7mQ29xRTbA', 'K7mQ29xRT/', 'ann@example.com', ...looksAlike]) {
      expect(normalizeInviteCode(text)).toBeNull();
    }
  });
});
