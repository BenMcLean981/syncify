import type { Remote } from './remote';
import { NetworkError } from './remote-errors';

/**
 * Wraps a remote with an on/off switch. While off, every call fails as if
 * the network were down. Used to simulate going offline.
 */
export class SwitchableRemote implements Remote {
  private readonly _inner: Remote;

  private _online = true;

  public constructor(inner: Remote) {
    this._inner = inner;
  }

  public setOnline(online: boolean): void {
    this._online = online;
  }

  public listRefs: Remote['listRefs'] = async () => {
    this.assertOnline();
    return this._inner.listRefs();
  };

  public fetch: Remote['fetch'] = async (want, have) => {
    this.assertOnline();
    return this._inner.fetch(want, have);
  };

  public push: Remote['push'] = async (commits, updates) => {
    this.assertOnline();
    return this._inner.push(commits, updates);
  };

  private assertOnline(): void {
    if (!this._online) {
      throw new NetworkError('The network is unavailable.');
    }
  }
}
