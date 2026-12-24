function configuredHttps(value: unknown): URL | undefined {
  if (typeof value !== 'string') return;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch { /* Unconfigured or invalid. */ }
}

const github = configuredHttps(import.meta.env.PUBLIC_GITHUB_URL);
export const repository = github?.hostname === 'github.com' && /^\/[\w.-]+\/[\w.-]+\/?$/.test(github.pathname) ? github.href : undefined;
export const reportChannel = configuredHttps(import.meta.env.PUBLIC_REPORT_URL)?.href;
