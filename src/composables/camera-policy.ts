function hasFeatureCheck(policy: unknown): policy is { allowsFeature(name: string): unknown } {
  return (
    typeof policy === 'object' &&
    policy !== null &&
    'allowsFeature' in policy &&
    typeof policy.allowsFeature === 'function'
  );
}

// Browsers expose the camera policy under different names. An unknown
// policy still allows the browser to present its own permission prompt.
export function cameraAllowed(): boolean | undefined {
  const policy =
    'permissionsPolicy' in document
      ? document.permissionsPolicy
      : 'featurePolicy' in document
        ? document.featurePolicy
        : undefined;
  if (!hasFeatureCheck(policy)) return undefined;
  const allowed = policy.allowsFeature('camera');
  return typeof allowed === 'boolean' ? allowed : undefined;
}
