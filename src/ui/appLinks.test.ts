import { inviteShareText } from './appLinks';

describe('invite share text', () => {
  it('adds the download link on its own line once there is one', () => {
    expect(inviteShareText('Join me', 'https://example.test/app')).toBe('Join me\nhttps://example.test/app');
  });

  it('is just the message while there is no link', () => {
    expect(inviteShareText('Join me', '')).toBe('Join me');
  });
});
