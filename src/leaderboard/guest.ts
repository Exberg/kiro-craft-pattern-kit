const GUEST_KEY = 'paper-ghost-shop:leaderboard-guest';

interface Guest {
  nickname: string;
  token: string;
  wallShared?: boolean;
}

let guest: Guest | null = null;

export function loadGuest(): Guest | null {
  if (guest) return guest;
  try {
    const saved = JSON.parse(localStorage.getItem(GUEST_KEY) ?? 'null');
    if (typeof saved?.nickname === 'string' && typeof saved?.token === 'string') guest = saved;
  } catch { /* Private browsing can disable local storage. */ }
  return guest;
}

export function saveGuest(nickname: string, wallShared = loadGuest()?.wallShared): Guest {
  guest = { nickname, token: loadGuest()?.token ?? crypto.randomUUID(), wallShared };
  try { localStorage.setItem(GUEST_KEY, JSON.stringify(guest)); } catch { /* Keep the guest in memory. */ }
  return guest;
}

export async function publicGuestId(): Promise<string | null> {
  const token = loadGuest()?.token;
  if (!token || !crypto.subtle) return null;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token.toLowerCase()));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
