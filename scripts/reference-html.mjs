const ENDPOINT_PLACEHOLDER = 'https://api.example.invalid/graphql';

const escapeHtml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

export function replaceApiEndpoint(html, endpoint) {
  const publicEndpoint = escapeHtml(new URL(endpoint).href);
  const updatedHtml = html.replaceAll(ENDPOINT_PLACEHOLDER, publicEndpoint);
  if (updatedHtml.includes(ENDPOINT_PLACEHOLDER) || !updatedHtml.includes(publicEndpoint)) {
    throw new Error('SpectaQL did not emit the configured API endpoint; existing documentation was preserved.');
  }
  return updatedHtml;
}
