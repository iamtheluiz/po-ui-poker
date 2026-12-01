export interface StoredSession {
  name: string;
  token: string;
}

const NAME_KEY = 'poker:name';
const sessionKey = (code: string) => `poker:session:${code.toUpperCase()}`;

export function loadName(): string {
  return localStorage.getItem(NAME_KEY) ?? '';
}

export function saveName(name: string): void {
  localStorage.setItem(NAME_KEY, name);
}

export function loadSession(code: string): StoredSession | null {
  try {
    const raw = localStorage.getItem(sessionKey(code));
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

export function saveSession(code: string, session: StoredSession): void {
  localStorage.setItem(sessionKey(code), JSON.stringify(session));
}

export function clearSession(code: string): void {
  localStorage.removeItem(sessionKey(code));
}
