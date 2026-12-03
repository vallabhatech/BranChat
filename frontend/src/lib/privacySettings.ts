const CLOUD_FALLBACK_CONSENT_KEY = 'branchat.cloud-fallback-consent';

export function hasCloudFallbackConsent(): boolean {
  return localStorage.getItem(CLOUD_FALLBACK_CONSENT_KEY) === 'granted';
}

export function setCloudFallbackConsent(allowed: boolean): void {
  if (allowed) {
    localStorage.setItem(CLOUD_FALLBACK_CONSENT_KEY, 'granted');
  } else {
    localStorage.removeItem(CLOUD_FALLBACK_CONSENT_KEY);
  }
}

export function requestCloudFallbackConsent(): boolean {
  if (hasCloudFallbackConsent()) return true;

  const allowed = window.confirm(
    'Chrome on-device AI is unavailable. Allow BranChat to send this message, the conversation history, and any included branch context to the configured cloud AI provider? You can revoke this choice in Settings.'
  );

  if (allowed) setCloudFallbackConsent(true);
  return allowed;
}
