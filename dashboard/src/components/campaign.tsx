import type { Campaign } from '../api/types';
import { formatNumber, formatSpan } from '../lib/format';

/** One line for a grouped attack run. */
export function CampaignSummary({ campaign, family }: { campaign: Campaign; family?: string }) {
  const span = formatSpan(campaign.startedAt, campaign.lastAt);
  const name = family ?? campaign.family;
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
