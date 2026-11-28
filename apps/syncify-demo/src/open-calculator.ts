import { openIndexedDbStores } from '@syncify/browser';
import {
  calculator,
  calculatorCodec,
  type CalculatorCommand,
  type CalculatorState,
} from '@syncify/calculator';
import {
  firstOf,
  type Integration,
  keepOurs,
  keepTheirs,
  manual,
  type MergeStrategy,
  openSyncedDocument,
  replayTheirs,
  SelectableMergeStrategy,
  SwitchableRemote,
  type SyncedDocument,
} from '@syncify/core';
import { HttpRemote } from '@syncify/http';

export type StrategyName = 'replay' | 'mine' | 'theirs' | 'ask';

export const STRATEGIES: ReadonlyArray<{ name: StrategyName; label: string }> =
  [
    { name: 'replay', label: 'Replay their changes on mine' },
    { name: 'mine', label: 'Keep mine' },
    { name: 'theirs', label: 'Keep theirs' },
    { name: 'ask', label: 'Ask me' },
  ];

export type OpenCalculator = {
  readonly actorId: string;
  readonly document: SyncedDocument<CalculatorState, CalculatorCommand>;
  readonly remote: SwitchableRemote;
  readonly selectStrategy: (name: StrategyName) => void;
};

/**
 * Opens this tab's replica of a calculator document. Each tab is its own
 * replica (its own IndexedDB database), so two tabs sync through the server
 * exactly as two devices would.
 */
export async function openCalculator(
  documentId: string,
  actorId: string,
  integration: Integration,
): Promise<OpenCalculator> {
  const remote = new SwitchableRemote(
    new HttpRemote(`/api/docs/${documentId}`),
  );
  const strategy = new SelectableMergeStrategy(makeStrategy('replay'));
  const stores = await openIndexedDbStores(
    `calculator:${documentId}:${actorId}`,
  );

  const document = await openSyncedDocument({
    document: documentId,
    initial: { value: 0 },
    model: calculator,
    codec: calculatorCodec,
    ...stores,
    author: actorId,
    remote,
    strategy,
    intervalMs: 3_000,
    integration,
  });

  return {
    actorId,
    document,
    remote,
    selectStrategy: (name) => strategy.select(makeStrategy(name)),
  };
}

function makeStrategy(
  name: StrategyName,
): MergeStrategy<CalculatorState, CalculatorCommand> {
  switch (name) {
    case 'replay':
      return firstOf(replayTheirs(calculator), manual());
    case 'mine':
      return keepOurs();
    case 'theirs':
      return keepTheirs();
    case 'ask':
      return manual();
  }
}
