import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const ConfluenceByline = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    invoke('getConfluencePolicyCoverage')
      .then(setData)
      .catch((e) => setError(e.message || 'Policy sync failed.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner size="medium" />;
  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Text>No policy data available.</Text>;

  const s = data.pipelineSummary;
  return (
    <Stack space="space.150">
      <Heading as="h4">VendorGate Policy Sync — {data.pageTitle}</Heading>
      <Text>
        Active Governed Spend: ${s.totalAnnualSpendUsd.toLocaleString('en-US')}/yr ·
        Negotiable Savings: ${s.totalNegotiableSavingsUsd.toLocaleString('en-US')} ·
        Auto-Renewal Traps: {s.autoRenewalTraps}
      </Text>
      {data.governedDeals.map((d) => (
        <Box key={d.issueKey} padding="space.100" backgroundColor="elevation.surface.sunken">
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Text weight="bold">{d.issueKey}</Text>
            <Lozenge appearance={d.riskFlags.length > 0 ? 'removed' : 'success'}>
              {d.riskFlags.length > 0 ? `${d.riskFlags.length} RED FLAGS` : 'POLICY ALIGNED'}
            </Lozenge>
            <Text>{d.summary.slice(0, 65)}</Text>
          </Inline>
        </Box>
      ))}
    </Stack>
  );
};

ForgeReconciler.render(<ConfluenceByline />);
