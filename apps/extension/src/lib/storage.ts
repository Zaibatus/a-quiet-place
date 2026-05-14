import browser from 'webextension-polyfill';

const KEYS = {
  API_TOKEN: 'apiToken',
  KINDLE_EMAIL: 'kindleEmail',
  API_BASE: 'apiBase',
} as const;

const DEFAULT_API_BASE = 'http://localhost:8787';

export async function getApiToken(): Promise<string | null> {
  const data = await browser.storage.local.get(KEYS.API_TOKEN);
  return (data[KEYS.API_TOKEN] as string | undefined) ?? null;
}

export async function setApiToken(token: string): Promise<void> {
  await browser.storage.local.set({ [KEYS.API_TOKEN]: token });
}

export async function getKindleEmail(): Promise<string | null> {
  const data = await browser.storage.local.get(KEYS.KINDLE_EMAIL);
  return (data[KEYS.KINDLE_EMAIL] as string | undefined) ?? null;
}

export async function setKindleEmail(email: string): Promise<void> {
  await browser.storage.local.set({ [KEYS.KINDLE_EMAIL]: email });
}

export async function getApiBase(): Promise<string> {
  const data = await browser.storage.local.get(KEYS.API_BASE);
  return (data[KEYS.API_BASE] as string | undefined) ?? DEFAULT_API_BASE;
}
