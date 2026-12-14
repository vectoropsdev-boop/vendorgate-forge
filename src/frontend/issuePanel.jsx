import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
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

const VERDICT_TONE = {
  READY_FOR_SIGNATURE: 'success',
  REDLINES_NEEDED: 'moved',
  BLOCKED_MISSING_DOCS: 'removed',
};

const App = () => {
  const [audit, setAudit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await invoke('getVendorAudit');
      setAudit(data);
    } catch (e) {
      setError(e.message || 'Failed to run VendorGate audit.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const runAction = async (fnName, payload, successMsg) => {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const res = await invoke(fnName, payload);
      setNotice(res?.createdKey ? `${successMsg} (${res.createdKey})` : successMsg);
      await load();
    } catch (e) {
      setError(e.message || 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner size="medium" />;
  if (error) return <SectionMessage appearance="error" title="VendorGate Error"><Text>{error}</Text></SectionMessage>;
  if (!audit) return <Text>No procurement audit available.</Text>;

  const acvLabel = audit.terms.annualValueUsd
    ? `$${audit.terms.annualValueUsd.toLocaleString('en-US')}/yr`
    : 'Unpriced';

  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Heading as="h4">Deal Readiness: {audit.readinessScore}/100</Heading>
        <Lozenge appearance={VERDICT_TONE[audit.verdict] || 'default'}>{audit.verdict.replace(/_/g, ' ')}</Lozenge>
        <Badge appearance="primary">{acvLabel}</Badge>
      </Inline>

      {audit.priceDriftAlert && (
        <SectionMessage appearance="warning" title="Post-Approval Price / Term Drift Detected">
          <Text>
            Commercial terms changed after Finance locked approval (Original ACV: $
            {(audit.approvalLock?.annualValueUsd || 0).toLocaleString('en-US')}). Re-review before signature.
          </Text>
        </SectionMessage>
      )}

      {notice && (
        <SectionMessage appearance="confirmation">
          <Text>{notice}</Text>
        </SectionMessage>
      )}

      <Box padding="space.150" backgroundColor="elevation.surface.sunken">
        <Stack space="space.075">
          <Text>Approval Routing: {audit.approvalTier.label} ({audit.approvalTier.approvers.join(', ')})</Text>
          <Text>
            3-Year Compounded TCO: ${audit.tco.total3YrUsd.toLocaleString('en-US')} (Uplift {audit.tco.assumedUpliftPct}%/yr) · Est. Negotiable Savings: ${audit.tco.estimatedNegotiableSavings3YrUsd.toLocaleString('en-US')}
          </Text>
          <Text>Canonical Approval Digest: {audit.approvalDigest.slice(0, 20)}…</Text>
        </Stack>
      </Box>

      {audit.riskFlags.length > 0 && (
        <Stack space="space.075">
          <Heading as="h5">Contract Red Flags ({audit.riskFlags.length})</Heading>
          {audit.riskFlags.map((rf) => (
            <Stack key={rf.code} space="space.050">
              <Inline space="space.100" alignBlock="center" shouldWrap>
                <Lozenge appearance={rf.severity === 'HIGH' ? 'removed' : 'moved'}>{rf.severity}</Lozenge>
                <Text weight="bold">{rf.code.replace(/_/g, ' ')}</Text>
              </Inline>
              <Text>{rf.message}</Text>
            </Stack>
          ))}
        </Stack>
      )}

      <Stack space="space.075">
        <Heading as="h5">7-Gate Commercial Checklist</Heading>
        {audit.gates.map((g) => (
          <Stack key={g.id} space="space.025">
            <Inline space="space.100" alignBlock="center" shouldWrap>
              <Lozenge appearance={g.passed ? 'success' : 'removed'}>{g.passed ? 'PASS' : 'GAP'}</Lozenge>
              <Text weight="bold">{g.title}</Text>
            </Inline>
            {g.remediation && <Text>{g.remediation}</Text>}
          </Stack>
        ))}
      </Stack>

      <Inline space="space.100" shouldWrap>
        <Button appearance="primary" isDisabled={busy} onClick={() => runAction('lockFinanceApproval', {}, 'Finance approval digest locked in Forge KVS.')}>
          Lock Approval
        </Button>
        <Button isDisabled={busy} onClick={() => runAction('postRedlineComment', {}, 'Posted non-inflating VendorGate redline brief.')}>
          Post Redlines
        </Button>
        <Button isDisabled={busy} onClick={() => runAction('createApprovalTask', { approverRole: audit.approvalTier.approvers[0] || 'VP Finance' }, 'Created approval sign-off task')}>
          Create Sign-Off Task
        </Button>
        <Button appearance="subtle" isDisabled={busy} onClick={load}>
          Refresh
        </Button>
      </Inline>
    </Stack>
  );
};

ForgeReconciler.render(<App />);
