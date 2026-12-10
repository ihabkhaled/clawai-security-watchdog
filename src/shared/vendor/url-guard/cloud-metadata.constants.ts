/**
 * Cloud instance-metadata and credential addresses: AWS / OpenStack / DigitalOcean / Azure,
 * Alibaba, Oracle, the AWS ECS and EKS credential endpoints, and AWS and Google over IPv6. They
 * hand credentials to anything that can send a GET, so no setting ever allows them.
 */
export const CLOUD_METADATA_IPV4_ADDRESSES: readonly string[] = [
  '169.254.169.254',
  '100.100.100.200',
  '192.0.0.192',
  '169.254.170.2',
  '169.254.170.23',
];

export const CLOUD_METADATA_IPV6_ADDRESSES: readonly string[] = [
  'fd00:ec2::254',
  'fd00:ec2::23',
  'fd20:ce::254',
];

export const CLOUD_METADATA_HOSTNAMES: ReadonlySet<string> = new Set([
  'metadata.google.internal',
  'metadata.goog',
]);

export const IPV6_ADDRESS_GROUPS = 8;
