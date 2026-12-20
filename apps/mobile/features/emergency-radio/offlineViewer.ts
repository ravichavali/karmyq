/**
 * Who is using emergency radio mode when the app could not reach the server at start (Sprint 158,
 * Codex narrow check). The auth check keeps the token when the network fails and removes it, with the
 * remembered member id, on sign-out or a refused token. So a member id with a token beside it means
 * this member is still signed in on this phone; either one missing means nobody is.
 */
export async function offlineViewer(store: {
  getItem(key: string): Promise<string | null>;
}): Promise<string | null> {
  const [token, userId] = await Promise.all([
    store.getItem("token"),
    store.getItem("userId"),
  ]);
  return token && userId ? userId : null;
}
