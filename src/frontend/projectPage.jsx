import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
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

const ProjectPage = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [onlyRisky, setOnlyRisky] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await invoke('getSpendPipeline');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <Spinner size="large" />;
  if (!data) return <SectionMessage appearance="error"><Text>Could not load VendorGate spend pipeline.</Text></SectionMessage>;

  const s = data.summary;
  const rows = onlyRisky ? data.deals.filter((d) => d.riskFlags.length > 0 || d.readinessScore < 80) : data.deals;

  return (
    <Stack space="space.200">
      <Inline space="space.150" alignBlock="center" shouldWrap>
        <Heading as="h2">VendorGate Spend &amp; Renewal Hub — {data.projectKey}</Heading>
        <Button appearance={onlyRisky ? 'primary' : 'default'} onClick={() => setOnlyRisky(!onlyRisky)}>
          {onlyRisky ? 'Showing Redlines Only' : 'Filter Redlines & Traps'}
        </Button>
        <Button appearance="subtle" onClick={load}>Refresh Pipeline</Button>
      </Inline>

      <Inline space="space.150" shouldWrap>
        <Box padding="space.150" backgroundColor="elevation.surface.sunken">
          <Text weight="bold">Active Annual Spend: ${s.totalAnnualSpendUsd.toLocaleString('en-US')}</Text>
        </Box>
        <Box padding="space.150" backgroundColor="elevation.surface.sunken">
          <Text weight="bold">3-Yr Projected TCO: ${s.total3YrTcoUsd.toLocaleString('en-US')}</Text>
        </Box>
        <Box padding="space.150" backgroundColor="elevation.surface.sunken">
          <Text weight="bold">Est. Negotiable Savings: ${s.totalNegotiableSavingsUsd.toLocaleString('en-US')}</Text>
        </Box>
        <Box padding="space.150" backgroundColor="elevation.surface.sunken">
          <Text weight="bold">Pending CFO/Exec Sign-Offs: {s.pendingExecApprovals} · Auto-Renewal Traps: {s.autoRenewalTraps}</Text>
        </Box>
      </Inline>

      <Stack space="space.100">
        {rows.map((d) => (
          <Box key={d.issueKey} padding="space.150" backgroundColor="elevation.surface.sunken">
            <Stack space="space.050">
              <Inline space="space.100" alignBlock="center" shouldWrap>
                <Text weight="bold">{d.issueKey}</Text>
                <Text>{d.summary}</Text>
                <Lozenge appearance={d.verdict === 'READY_FOR_SIGNATURE' ? 'success' : d.verdict === 'REDLINES_NEEDED' ? 'moved' : 'removed'}>
                  {d.readinessScore}/100 {d.verdict.replace(/_/g, ' ')}
                </Lozenge>
              </Inline>
              <Text>
                ACV: {d.terms.annualValueUsd ? `$${d.terms.annualValueUsd.toLocaleString('en-US')}` : 'Unpriced'} ·
                Tier: {d.approvalTier.label} · Red Flags: {d.riskFlags.length}
              </Text>
            </Stack>
          </Box>
        ))}
      </Stack>
    </Stack>
  );
};

ForgeReconciler.render(<ProjectPage />);
