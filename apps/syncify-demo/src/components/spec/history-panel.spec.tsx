import type { CalculatorCommand, CalculatorState } from '@syncify/calculator';
import type { HistoryEntry } from '@syncify/core';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { HistoryPanel } from '../history-panel';

describe('HistoryPanel', () => {
  it('lists each commit with what it did, who did it and the result', () => {
    render(<HistoryPanel entries={entries} me='tab-a' />);

    const rows = within(screen.getByRole('list', { name: 'History' }))
      .getAllByRole('listitem')
      .map(readAnnouncedText);

    expect(rows).toEqual([
      'Undid a change · you→ 25',
      'Merged both sides · you→ 30',
      '× 2 · tab-b→ 20',
      '+ 5 · you→ 15',
      'Started→ 10',
    ]);
  });
});

/** Text content without decorative aria-hidden parts. */
function readAnnouncedText(element: HTMLElement): string {
  const copy = element.cloneNode(true) as HTMLElement;
  copy
    .querySelectorAll('[aria-hidden="true"]')
    .forEach((node) => node.remove());

  return copy.textContent ?? '';
}

const entries: ReadonlyArray<HistoryEntry<CalculatorState, CalculatorCommand>> =
  [
    entry('undo', 'tab-a', [{ op: 'subtract', n: 5 }], 25),
    entry('merge', 'tab-a', [{ op: 'multiply', n: 2 }], 30),
    entry('change', 'tab-b', [{ op: 'multiply', n: 2 }], 20),
    entry('change', 'tab-a', [{ op: 'add', n: 5 }], 15),
    entry('root', null, null, 10),
  ];

function entry(
  kind: HistoryEntry<CalculatorState, CalculatorCommand>['kind'],
  author: string | null,
  commands: ReadonlyArray<CalculatorCommand> | null,
  value: number,
): HistoryEntry<CalculatorState, CalculatorCommand> {
  return {
    hash: `${kind}-${value}`,
    parents: [],
    kind,
    author,
    time: 0,
    commands,
    state: { value },
  };
}
