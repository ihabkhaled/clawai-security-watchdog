import type { Campaign } from '../api/types';
import { formatNumber, formatSpan } from '../lib/format';

/** One line for a grouped attack run. */
export function CampaignSummary({
  campaign,
  kind,
  family,
}: {
  campaign: Campaign;
  kind: string | null | undefined;
  family?: string;
}) {
  const span = formatSpan(campaign.startedAt, campaign.lastAt);
  // A run with no recognised probe carries the alert kind here, which is not a probe family.
  const name = family ?? (campaign.family === kind ? '' : campaign.family);
  return (
    <ul className="row plain small muted" aria-label="Grouped attack run">
      <li>Requests: {formatNumber(campaign.requests)}</li>
      {span === null ? null : <li>{span}</li>}
      <li>Different paths: {campaign.paths.length}</li>
      <li>Source addresses: {formatNumber(campaign.sourceCount)}</li>
      {name === '' ? null : <li className="strong break">Probe family: {name}</li>}
    </ul>
  );
}
