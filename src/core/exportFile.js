/** Download a JSON backup of all data (`suffix` marks encrypted files). Returns the file name. */
export function downloadJson(data, now = new Date(), suffix = '') {
  const name = `ultimate-speed-reading-${now.toISOString().slice(0, 10)}${suffix}.json`;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
  return name;
}
