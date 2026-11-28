import type { Integration } from '@syncify/core';
import { useEffect, useState } from 'react';

import { CalculatorScreen } from './components/calculator-screen';
import { readOrCreateActorId, readOrCreateDocumentId } from './identity';
import { type OpenCalculator, openCalculator } from './open-calculator';

export function App() {
  const [opened, setOpened] = useState<OpenCalculator | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [integration, setIntegration] = useState<Integration>(readIntegration);

  useEffect(() => {
    let closed = false;
    const pending = openCalculator(
      readOrCreateDocumentId(),
      readOrCreateActorId(),
      integration,
    );

    pending
      .then((calculator) => !closed && setOpened(calculator))
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : String(e)),
      );

    return () => {
      closed = true;
      void pending.then(({ document }) => document.close());
    };
  }, [integration]);

  if (error) {
    return (
      <p className='p-8 text-red-300'>Could not open the document: {error}</p>
    );
  }

  if (!opened) {
    return <p className='p-8 text-neutral-400'>Opening…</p>;
  }

  return (
    <CalculatorScreen
      calculator={opened}
      integration={integration}
      onIntegrationChange={(next) => {
        writeIntegration(next);
        setOpened(null);
        setIntegration(next);
      }}
    />
  );
}

const INTEGRATION_KEY = 'syncify-integration';

/** Per-tab preference; falls back to merging when storage is unavailable. */
function readIntegration(): Integration {
  try {
    return sessionStorage.getItem(INTEGRATION_KEY) === 'rebase'
      ? 'rebase'
      : 'merge';
  } catch {
    return 'merge';
  }
}

function writeIntegration(integration: Integration): void {
  try {
    sessionStorage.setItem(INTEGRATION_KEY, integration);
  } catch {
    // The choice then lasts only until the tab reloads.
  }
}
