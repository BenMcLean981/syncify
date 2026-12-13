import {
  type Commit,
  type Hash,
  NetworkError,
  type PushResult,
  type RefName,
  type RefUpdate,
  RemoteError,
  type Remote,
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
    const response = await this.send(path, body);

    if (!response.ok) {
      throw new RemoteError(await describeFailure(response), response.status);
    }

    return (await response.json()) as T;
  }

  /** Any failure to get a response at all means the server is unreachable. */
  private async send(path: string, body: unknown): Promise<Response> {
    try {
      return await this._fetch(`${this._baseUrl}/${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);

      throw new NetworkError(`Could not reach the server: ${reason}`);
    }
  }
}

/** Uses the handler's { error } message when there is one. */
async function describeFailure(response: Response): Promise<string> {
  const text = await response.text().catch(() => '');
  const detail = readErrorMessage(text) ?? text;

  return `The server answered ${response.status}${detail ? `: ${detail}` : '.'}`;
}

function readErrorMessage(text: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(text);

    return typeof parsed === 'object' &&
      parsed !== null &&
      'error' in parsed &&
      typeof parsed.error === 'string'
      ? parsed.error
      : undefined;
  } catch {
    return undefined;
  }
}
