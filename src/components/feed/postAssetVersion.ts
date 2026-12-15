export function postAssetVersion(version?: string) {
  return version ? '?v=' + encodeURIComponent(version) : '';
}
