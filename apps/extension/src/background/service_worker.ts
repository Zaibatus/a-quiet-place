import browser from 'webextension-polyfill';

// Service workers are evicted between events — no module-level state.
// Use chrome.storage.session for ephemeral, chrome.storage.local for persisted.

browser.runtime.onMessage.addListener(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (message: unknown, _sender: any, sendResponse: (r: unknown) => void): true | void => {
    if (typeof message !== 'object' || message === null) return;
    const msg = message as { type: string; payload?: unknown };

    if (msg.type === 'GET_ACTIVE_TAB_URL') {
      browser.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
        sendResponse({ url: tabs[0]?.url ?? null });
      });
      return true; // keep channel open for async response
    }
  },
);

export {};
