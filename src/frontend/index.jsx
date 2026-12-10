import React, { useEffect, useState, useCallback } from 'react';
import ForgeReconciler, {
  Button,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const PRIORITY_APPEARANCE = {
  Highest: 'removed',
  High: 'moved',
  Medium: 'inprogress',
  Low: 'default',
  Lowest: 'new',
};

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    invoke('getTriage')
      .then(setData)
      .catch((e) => setError(e.message || 'Could not load the triage verdict.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <Stack space="space.200" alignment="center">
        <Spinner size="medium" />
        <Text>Analysing this issue…</Text>
      </Stack>
    );
  }

  if (error) {
    return (
      <Stack space="space.200">
        <SectionMessage title="TriagePilot could not analyse this issue" appearance="warning">
          <Text>{error}</Text>
        </SectionMessage>
        <Button appearance="primary" onClick={load}>
          Try again
        </Button>
      </Stack>
    );
  }

  const { issue, summary, status, assignee, verdict, duplicates } = data;
  return (
    <Stack space="space.200">
      <Heading as="h3">
        {issue} — {summary}
      </Heading>
      <Inline space="space.100" alignBlock="center">
        <Text>Status: {status}</Text>
        {assignee ? <Text>Assignee: {assignee}</Text> : <Text>No assignee</Text>}
      </Inline>

      <Inline space="space.100" alignBlock="center">
        <Text>Recommended priority:</Text>
        <Lozenge appearance={PRIORITY_APPEARANCE[verdict.recommendedPriority] || 'default'}>
          {verdict.recommendedPriority}
        </Lozenge>
        <Text>
          (currently {verdict.currentPriority}, confidence {Math.round(verdict.confidence * 100)}%)
        </Text>
      </Inline>

      {verdict.reasons.length > 0 && (
        <Stack space="space.050">
          <Text>Why:</Text>
          {verdict.reasons.map((reason, i) => (
            <Text key={i}>• {reason}</Text>
          ))}
        </Stack>
      )}

      {verdict.missingInfo.length > 0 && (
        <SectionMessage title="Missing information" appearance="information">
          <Text>This issue is missing: {verdict.missingInfo.join(', ')}.</Text>
        </SectionMessage>
      )}

      {verdict.riskFlags.length > 0 && (
        <Inline space="space.100">
          {verdict.riskFlags.map((flag) => (
            <Lozenge key={flag} appearance="moved">
              {flag}
            </Lozenge>
          ))}
        </Inline>
      )}

      {verdict.suggestedLabels.length > 0 && (
        <Text>Suggested labels: {verdict.suggestedLabels.join(', ')}</Text>
      )}

      <Heading as="h3">Possible duplicates</Heading>
      {duplicates.length === 0 ? (
        <Text>No strong duplicate candidates found.</Text>
      ) : (
        <Stack space="space.050">
          {duplicates.map((d) => (
            <Text key={d.key}>
              {d.key} — {d.summary} (score {d.score.toFixed(2)}
              {d.sharedTerms.length > 0 ? `, shares: ${d.sharedTerms.join(', ')}` : ''})
            </Text>
          ))}
        </Stack>
      )}

      <Inline space="space.100">
        <Button appearance="primary" onClick={load}>
          Re-analyse
        </Button>
      </Inline>
      <Text>
        Tip: ask TriagePilot in Rovo Chat to apply this verdict, or to check the whole
        backlog — it will always show the exact changes first and ask you to confirm.
      </Text>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
