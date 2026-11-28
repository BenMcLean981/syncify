/** The remote could not be reached at all. */
export class NetworkError extends Error {
  public override readonly name = 'NetworkError';
}

/** The remote was reached but answered with a failure. */
export class RemoteError extends Error {
  public override readonly name = 'RemoteError';

  /** The HTTP status, when the remote is an HTTP server. */
  public readonly status: number | undefined;

  public constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}
