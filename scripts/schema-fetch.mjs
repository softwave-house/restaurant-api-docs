import { writeFile } from 'node:fs/promises';
import { getIntrospectionQuery, buildClientSchema } from 'graphql';

export async function fetchSchema(endpoint, token, destination, environment) {
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    throw new Error(`${environment}_GRAPHQL_URL must be a valid HTTP(S) URL.`);
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error(`${environment}_GRAPHQL_URL must be an HTTP(S) URL without embedded credentials.`);
  }

  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: getIntrospectionQuery() }),
      signal: AbortSignal.timeout(30_000),
      redirect: 'error',
    });
  } catch {
    throw new Error(`Unable to reach ${environment}_GRAPHQL_URL (network, TLS, or timeout error).`);
  }

  if (!response.ok) {
    const hint = response.status === 401 || response.status === 403
      ? ' Check the configured Bearer token and introspection permissions.'
      : '';
    throw new Error(`${environment} GraphQL endpoint returned HTTP ${response.status}.${hint}`);
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`${environment} GraphQL endpoint returned invalid JSON.`);
  }
  if (payload.errors?.length) {
    throw new Error(`${environment} introspection query returned ${payload.errors.length} GraphQL error(s); introspection may be disabled or unauthorized.`);
  }
  if (!payload.data?.__schema) {
    throw new Error(`${environment} endpoint response did not contain data.__schema.`);
  }
  try {
    buildClientSchema(payload.data);
  } catch {
    throw new Error(`${environment} endpoint returned an invalid or incomplete introspection schema.`);
  }

  await writeFile(destination, `${JSON.stringify(payload, null, 2)}\n`, { flag: 'wx' });
  return payload;
}
