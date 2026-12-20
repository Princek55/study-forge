/**
 * NEURAL frontend configuration constants.
 * Note: REXIFY_MORE_URL is intentionally kept in configuration only
 * and must NEVER be displayed visibly anywhere in the UI.
 */

import donationQrImg from '@/assets/donation-qr.jpg';

export const NEURAL_CONFIG = {
  productName: 'STUDYFORGE',
  legacyProductName: 'StudyForge',
  companyName: 'Rexify Studio',
  tagline: 'Think. Learn. Evolve.',
  version: '1.0.0',
  author: {
    name: 'Adwin Guldevkar',
    role: 'Backend Designer',
    companyRoleLabel: 'Backend Designer at Rexify Studio',
    education: 'B.Tech Data Science Student',
    githubUrl: 'https://github.com/Princek55',
    githubHandle: '@Princek55',
  },
  donationQrPath: donationQrImg as string | null,
  donationUpiId: 'adwin295@fam',
  donationRecipient: 'Prince Guldevkar',
} as const;

export const REXIFY_MORE_URL =
  'https://tunnel5.dlproxy.uk/download/ag1.eyJhcyI6NTU4MzYsImMiOiJBTjVZQzJtWnNydjhtMG4tYTJyQTFaQ2pUVXFhVDhyOG04QXRvTU5fUkJRV2pTaWxGb2NQRU51dHV5bm12YlBRNmUwWWFlNkEwRGJFTDdXTVY1ZFB2ZGxTTExUbHNfZmZsTVN4aXhEcWY1Nzl0NHBiT1NGelZLYWdIMS01R3JlRnB1N1NIZnN5TTZ1Y3hjS2Q1NlNqS1RBZjdiTC1vckhEN083eDdvQlR4NDFsbTZFR0ZPYk9pYTllSG9DYTRsRGY2MHVOYVhWNXZwZkUxMDVwOEJBNmVaZXZZem93WXhrNUtZWkdwTGRQOTgzdkk4TEVyV3JIbFZ5bC14T0RkZGZKMHB6UUJTMWtwYjd6cUZOal9fOFY3cWZlLVd2LXM1X2k0UzJ4TDRKeUR2b1hlT0hjaGxVZk9Kckl6U1o3d09MdXgzT2xROEdwOW9PQTFwTW5ZdGF6a0lZNnNNaTB4LVZ2Yk5kUnpzbXBBYjg4eTdMQVg4ek9TZ1J0U2U1ajM2eXciLCJmIjoxNzUwMzksImkiOjE3OTc2OTkxMDQsImlwIjoiMjQwOTo0MGMyOjI2OjE5YzE6Oi82NCIsImoiOiJWdnlaNENYcUZRS2hNcVgwIiwiayI6MSwidCI6ImUiLCJ2IjoxLCJ4IjoxNzk3ODcxOTA0fQ.bwia8dGyu56BGZiljy9yh7xax3BJmPbsUHFAScMcjZHJC_MBF6UHSIAsZ5DqgTK0_zBU9YrVsJ4OGuAOFSSOCA';

export function isValidSafeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function openSafeExternalUrl(url: string): void {
  if (!isValidSafeUrl(url)) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function openRexifyMoreUrl(): void {
  window.open(REXIFY_MORE_URL, '_blank', 'noopener,noreferrer');
}
