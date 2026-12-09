import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSchema, introspectionFromSchema } from 'graphql';
import { isVisibleChangelogEntry, updateChangelog } from '../scripts/schema-changes.mjs';
import { replaceApiEndpoint } from '../scripts/reference-html.mjs';

function snapshot(sdl) {
  return { data: introspectionFromSchema(buildSchema(sdl)) };
}

test('does not log the initial snapshot as changes', () => {
  const initial = snapshot('type Query { status: String } type User { id: ID! }');
  const first = updateChangelog(null, initial, null, new Date('2026-01-01T00:00:00Z'));
  const changed = snapshot('type Query { status: String newThing: String } type User { id: ID! name: String }');
  const result = updateChangelog(initial, changed, first, new Date('2026-01-02T00:00:00Z'));

  assert.deepEqual(first.entries, []);
  assert.deepEqual(result.entries.map(({ category, name }) => `${category}:${name}`).sort(), [
    'query:newThing',
    'type-field:User.name',
  ]);
});

test('compares added, modified, and removed operations and fields', () => {
  const before = snapshot(`
    type Query { oldThing: String user(id: ID!): User }
    type Mutation { removeMe: String }
    type Subscription { oldEvent: String }
    type User { id: ID! name: String }
  `);
  const after = snapshot(`
    type Query { user(id: ID!, locale: String!): User newThing: String }
    type Mutation { updateUser(id: ID!): User }
    type Subscription { newEvent: String }
    type User { id: ID! displayName: String }
    type Cart { id: ID! }
  `);
  const result = updateChangelog(before, after, null, new Date('2026-01-01T00:00:00Z'));
  const entries = new Map(result.entries.map((entry) => [`${entry.category}:${entry.name}`, entry]));

  assert.equal(entries.get('query:newThing').badge, 'NEW');
  assert.equal(entries.get('query:user').severity, 'breaking');
  assert.equal(entries.get('query:oldThing').badge, 'BREAKING');
  assert.equal(entries.get('type-field:User.name').badge, 'BREAKING');
  assert.equal(entries.get('type-field:User.displayName').badge, 'NEW');
  assert.equal(entries.get('mutation:updateUser').badge, 'NEW');
  assert.equal(entries.get('mutation:removeMe').badge, 'BREAKING');
  assert.equal(entries.get('subscription:newEvent').badge, 'NEW');
  assert.equal(entries.get('subscription:oldEvent').badge, 'BREAKING');
  assert.equal(entries.get('type:Cart').badge, 'NEW');
  assert.equal(entries.has('type:Query'), false);
});

test('preserves first publication timestamps and expires only non-breaking entries after seven days', () => {
  const initial = snapshot('type Query { old: String }');
  const changed = snapshot('type Query { fresh: String }');
  const publishedAt = new Date('2026-01-01T00:00:00Z');
  const first = updateChangelog(initial, changed, null, publishedAt);
  const unchanged = updateChangelog(changed, changed, first, new Date('2026-01-03T00:00:00Z'));

  assert.equal(unchanged.entries.find((entry) => entry.name === 'fresh').firstPublishedAt, publishedAt.toISOString());
  assert.ok(unchanged.entries.some((entry) => entry.name === 'old' && entry.severity === 'breaking'));
  assert.equal(isVisibleChangelogEntry(first.entries.find((entry) => entry.name === 'fresh'), new Date('2026-01-08T00:00:00Z')), false);
  assert.equal(isVisibleChangelogEntry(first.entries.find((entry) => entry.name === 'old'), new Date('2030-01-01T00:00:00Z')), true);
});

test('writes the configured endpoint into generated reference HTML safely', () => {
  const html = '<pre>https://api.example.invalid/graphql</pre>';
  const result = replaceApiEndpoint(html, 'https://testing.example.com/graphql?client=docs&mode=test');

  assert.equal(result, '<pre>https://testing.example.com/graphql?client=docs&amp;mode=test</pre>');
  assert.throws(() => replaceApiEndpoint('<html></html>', 'https://testing.example.com/graphql'), /did not emit the configured API endpoint/);
});
