import { useEffect, useState } from 'react';

import { CalculatorScreen } from './components/calculator-screen';
import { readOrCreateActorId, readOrCreateDocumentId } from './identity';
import { type OpenCalculator, openCalculator } from './open-calculator';

export function App() {
  const [opened, setOpened] = useState<OpenCalculator | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let closed = false;
    const pending = openCalculator(
      readOrCreateDocumentId(),
      readOrCreateActorId(),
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
  }, []);

  if (error) {
    return (
      <p className='p-8 text-red-300'>Could not open the document: {error}</p>
    );
  }

  if (!opened) {
    return <p className='p-8 text-neutral-400'>Opening…</p>;
  }

  return <CalculatorScreen calculator={opened} />;
}
