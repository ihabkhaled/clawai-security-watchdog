import { useState } from 'react';
import { fetchExport } from '../api/watchdog';
import type { QueryValue } from '../lib/query-string';
import { showToast } from './toast';

const LABELS = {
  csv: 'Export CSV',
  json: 'Export JSON',
  md: 'Export Markdown',
  cef: 'Export CEF (SIEM)',
  ocsf: 'Export OCSF (SIEM)',
};

function save(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportButtons({
  dataset,
  formats,
  filters,
}: {
  dataset: string;
  formats: readonly (keyof typeof LABELS)[];
  filters: () => Record<string, QueryValue>;
}) {
  const [busy, setBusy] = useState(false);
  const download = async (format: string): Promise<void> => {
    setBusy(true);
    try {
      const file = await fetchExport(dataset, format, filters());
      save(file.blob, file.filename);
      if (file.truncated) {
        showToast(
          'The file was cut short because there are too many rows. Narrow the filters and export again.',
          true,
        );
      }
    } catch {
      showToast('The export failed. Try again.', true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="row" role="group" aria-label="Export">
      {formats.map((format) => (
        <button key={format} type="button" disabled={busy} onClick={() => void download(format)}>
          {LABELS[format]}
        </button>
      ))}
      {busy ? <span className="muted small">Preparing the file...</span> : null}
    </div>
  );
}
