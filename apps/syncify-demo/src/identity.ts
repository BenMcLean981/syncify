/** The document lives in the URL hash so a copied link opens the same one. */
export function readOrCreateDocumentId(): string {
  const fromHash = window.location.hash.replace(/^#/, '');

  if (/^[A-Za-z0-9-]{1,64}$/.test(fromHash)) {
    return fromHash;
  }

  const created = `doc-${crypto.randomUUID().slice(0, 8)}`;
  window.history.replaceState(null, '', `#${created}`);

  return created;
}

/** One actor per tab, kept across reloads of that tab. */
export function readOrCreateActorId(): string {
  const key = 'syncify-actor';

  try {
    const existing = sessionStorage.getItem(key);

    if (existing) {
      return existing;
    }

    const created = `tab-${crypto.randomUUID().slice(0, 6)}`;
    sessionStorage.setItem(key, created);

    return created;
  } catch {
    return `tab-${crypto.randomUUID().slice(0, 6)}`;
  }
}
