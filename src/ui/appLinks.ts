// Where the person you invite can get the app, added to the invite message when it's set.
// TODO: fill in once the app has a store page or another download link. Empty: the message has no link.
export const APP_DOWNLOAD_URL = '';

// The text the phone's share sheet sends when the owner taps "Invite" or "Share invite".
export const inviteShareText = (message: string, url: string = APP_DOWNLOAD_URL) =>
  url ? `${message}\n${url}` : message;

// Help and contact, opened in the browser from Settings › Support.
export const SUPPORT_URL = 'https://calendar.irilia.app/about';
