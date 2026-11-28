import path from 'node:path';

import { RemoteHost } from '@syncify/core';
import { DiskObjectStore, DiskRefStore } from '@syncify/node';

/** Opens one RemoteHost per document, backed by its own folder on disk. */
export class DocumentHosts {
  private readonly _dataDirectory: string;

  private readonly _hosts = new Map<string, Promise<RemoteHost>>();

  public constructor(dataDirectory: string) {
    this._dataDirectory = dataDirectory;
  }

  public getHost(document: string): Promise<RemoteHost> {
    if (!DOCUMENT_ID.test(document)) {
      throw new Error(`"${document}" is not a valid document id.`);
    }

    let host = this._hosts.get(document);

    if (host === undefined) {
      host = this.openHost(document);
      this._hosts.set(document, host);
    }

    return host;
  }

  private openHost(document: string): Promise<RemoteHost> {
    const directory = path.join(this._dataDirectory, document);

    return RemoteHost.open(
      new DiskObjectStore(directory),
      new DiskRefStore(directory),
    );
  }
}

/** Letters, digits, dash and underscore only, so ids cannot escape the folder. */
const DOCUMENT_ID = /^[A-Za-z0-9_-]{1,64}$/;
