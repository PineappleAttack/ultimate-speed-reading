// Single-file build only: every content file is bundled into the page instead of being fetched.
const files = import.meta.glob('/public/content/**/*.json', { eager: true, import: 'default' });

/** @param {string} rel path below content/, for example "de/index.json" */
export const inlineContent = (rel) => files[`/public/content/${rel}`];
