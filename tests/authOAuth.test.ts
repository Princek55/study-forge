import { describe, expect, it } from 'vitest';
import {
  extractAuthErrorFromUrl,
  formatOAuthErrorMessage,
  parseAuthCallbackUrl,
} from '@/services/supabaseClient';

describe('OAuth callback URL parsing and error formatting', () => {
  it('parses PKCE authorization code from deep link query string', () => {
    const parsed = parseAuthCallbackUrl('studyforge://auth/callback?code=pkce_12345');
    expect(parsed).toEqual({
      accessToken: null,
      refreshToken: null,
      type: null,
      code: 'pkce_12345',
      tokenHash: null,
      error: null,
      errorDescription: null,
    });
  });

  it('parses implicit flow tokens and recovery type from hash fragment', () => {
    const parsed = parseAuthCallbackUrl(
      'com.studyforge.app://auth/callback#access_token=abc&refresh_token=xyz&type=recovery'
    );
    expect(parsed).toMatchObject({
      accessToken: 'abc',
      refreshToken: 'xyz',
      type: 'recovery',
      code: null,
      error: null,
    });
  });

  it('parses OTP token_hash and type', () => {
    const parsed = parseAuthCallbackUrl(
      'studyforge://auth/callback?token_hash=th_999&type=signup'
    );
    expect(parsed).toMatchObject({
      tokenHash: 'th_999',
      type: 'signup',
    });
  });

  it('extracts readable OAuth errors from both query and hash parameters', () => {
    expect(
      extractAuthErrorFromUrl(
        'studyforge://auth/callback?error=server_error&error_description=Unable+to+exchange+external+code'
      )
    ).toBe('Unable to exchange external code');

    expect(
      extractAuthErrorFromUrl(
        'com.studyforge.app://auth/callback#error=access_denied&error_description=access_denied'
      )
    ).toBe('OAuth sign-in was canceled.');

    expect(extractAuthErrorFromUrl('studyforge://auth/callback?code=ok_code')).toBeNull();
  });

  it('returns null for invalid URLs', () => {
    expect(parseAuthCallbackUrl('not a valid url')).toBeNull();
  });

  it('formats disabled provider errors with actionable Supabase guidance', () => {
    expect(formatOAuthErrorMessage('google', 'Unsupported provider: provider is not enabled')).toContain(
      'Google sign-in is not enabled in your Supabase project yet'
    );
    expect(formatOAuthErrorMessage('github', 'Unsupported provider: provider is not enabled')).toContain(
      'GitHub sign-in is not enabled in your Supabase project yet'
    );
    expect(formatOAuthErrorMessage('github', 'access_denied')).toBe('GitHub sign-in was canceled.');
  });
});
