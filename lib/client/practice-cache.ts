const FAVORITES_KEY = "offercoach:practice:favorites";
const WRONG_KEY = "offercoach:practice:wrong";

function canUseStorage() {
  return typeof window !== "undefined";
}

function readList(key: string): string[] {
  if (!canUseStorage()) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function writeList(key: string, ids: string[]) {
  if (!canUseStorage()) {
    return;
  }
  window.localStorage.setItem(key, JSON.stringify(ids));
}

export function getFavorites(): string[] {
  return readList(FAVORITES_KEY);
}

export function isFavorite(id: string): boolean {
  return getFavorites().includes(id);
}

export function toggleFavorite(id: string): boolean {
  const current = getFavorites();
  const exists = current.includes(id);
  const next = exists ? current.filter((v) => v !== id) : [...current, id];
  writeList(FAVORITES_KEY, next);
  return !exists;
}

export function getWrongQuestions(): string[] {
  return readList(WRONG_KEY);
}

export function isWrong(id: string): boolean {
  return getWrongQuestions().includes(id);
}

export function toggleWrong(id: string): boolean {
  const current = getWrongQuestions();
  const exists = current.includes(id);
  const next = exists ? current.filter((v) => v !== id) : [...current, id];
  writeList(WRONG_KEY, next);
  return !exists;
}
