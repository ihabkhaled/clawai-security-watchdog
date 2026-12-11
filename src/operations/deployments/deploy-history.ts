/**
 * The deployment history your deploy script appends to after a release is healthy, one line per
 * deployment: `<UTC time> <40 hex sha> <services…>`, for example with
 * `echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $(git rev-parse HEAD) api web" >> history.log`.
 */
export interface Deployment {
  at: Date;
  sha: string;
  services: string[];
}

const LINE = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z) ([0-9a-f]{40}) (.{0,2000})$/;
const SERVICE = /^[A-Za-z0-9_.-]{1,80}$/;
const MAX_SERVICES = 60;

/** Oldest first. A line that is not exactly this shape is skipped. */
export function parseDeployHistory(text: string): Deployment[] {
  return text.split('\n').flatMap((line): Deployment[] => {
    const match = LINE.exec(line.trimEnd());
    if (match === null) return [];
    const [, time = '', sha = '', rest = ''] = match;
    const at = new Date(time);
    if (Number.isNaN(at.getTime())) return [];
    return [
      {
        at,
        sha,
        services: rest
          .split(' ')
          .filter((word) => SERVICE.test(word))
          .slice(0, MAX_SERVICES),
      },
    ];
  });
}
