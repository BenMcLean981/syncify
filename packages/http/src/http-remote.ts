import type {
  Commit,
  Hash,
  PushResult,
  RefName,
  RefUpdate,
  Remote,
} from '@syncify/core';

/** Talks to a server that mounts createRemoteHandler at `baseUrl`. */
export class HttpRemote implements Remote {
  private readonly _baseUrl: string;

  private readonly _fetch: typeof fetch;

  public constructor(baseUrl: string, fetchFn: typeof fetch = fetch) {
    this._baseUrl = baseUrl.replace(/\/$/, '');
    // Called as a plain function: browsers reject fetch with any other `this`.
    this._fetch = (input, init) => fetchFn(input, init);
  }

  public async listRefs(): Promise<Readonly<Record<RefName, Hash>>> {
    const body = await this.request<{ refs: Record<RefName, Hash> }>('refs');

    return body.refs;
  }

  public async fetch(
    want: ReadonlyArray<Hash>,
    have: ReadonlyArray<Hash>,
  ): Promise<ReadonlyArray<Commit>> {
    const body = await this.request<{ commits: ReadonlyArray<Commit> }>(
      'fetch',
      { want, have },
    );

    return body.commits;
  }

  public async push(
    commits: ReadonlyArray<Commit>,
    updates: ReadonlyArray<RefUpdate>,
  ): Promise<PushResult> {
    return this.request<PushResult>('push', { commits, updates });
  }

  private async request<T>(path: string, body?: unknown): Promise<T> {
    const response = await this._fetch(`${this._baseUrl}/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(await describeFailure(response));
    }

    return (await response.json()) as T;
  }
}

async function describeFailure(response: Response): Promise<string> {
  const detail = await response.text().catch(() => '');

  return `The server answered ${response.status}${detail ? `: ${detail}` : '.'}`;
}
