import { buildClientSchema, isNonNullType, isObjectType, isInterfaceType, isInputObjectType, isEnumType } from 'graphql';

const BUILT_IN_TYPES = new Set(['String', 'Boolean', 'Int', 'Float', 'ID']);
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function unwrapSchema(snapshot) {
  const data = snapshot?.data ?? snapshot;
  if (!data?.__schema) {
    throw new Error('Invalid introspection snapshot: missing data.__schema.');
  }

  return buildClientSchema(data);
}

function typeFields(type) {
  if (isObjectType(type) || isInterfaceType(type)) {
    return type.getFields();
  }
  if (isInputObjectType(type)) {
    return type.getFields();
  }
  return {};
}

function fieldSignature(field) {
  const args = (field.args ?? [])
    .map((arg) => `${arg.name}:${String(arg.type)}=${arg.defaultValue ?? ''}:${arg.description ?? ''}:${arg.deprecationReason ?? ''}`)
    .sort();
  return `${String(field.type)}(${args.join(',')}):${field.defaultValue ?? ''}:${field.description ?? ''}:${field.deprecationReason ?? ''}`;
}

function argumentChanges(before, after) {
  const oldArgs = new Map((before.args ?? []).map((arg) => [arg.name, arg]));
  const newArgs = new Map((after.args ?? []).map((arg) => [arg.name, arg]));
  const details = [];
  let breaking = false;

  for (const [name, oldArg] of oldArgs) {
    const newArg = newArgs.get(name);
    if (!newArg) {
      details.push(`argument "${name}" was removed`);
      breaking = true;
    } else if (String(oldArg.type) !== String(newArg.type)) {
      details.push(`argument "${name}" changed from ${oldArg.type} to ${newArg.type}`);
      breaking = true;
    } else {
      if (oldArg.defaultValue !== newArg.defaultValue) {
        details.push(`default value for argument "${name}" changed`);
      }
      if (oldArg.description !== newArg.description) {
        details.push(`description for argument "${name}" changed`);
      }
      if (oldArg.deprecationReason !== newArg.deprecationReason) {
        details.push(`deprecation status for argument "${name}" changed`);
      }
    }
  }

  for (const [name, newArg] of newArgs) {
    if (!oldArgs.has(name)) {
      const required = isNonNullType(newArg.type) && newArg.defaultValue == null;
      details.push(`${required ? 'required' : 'optional'} argument "${name}" was added`);
      breaking ||= required;
    }
  }

  return { details, breaking };
}

function change({ name, category, changeType, severity, description }) {
  const badge = severity === 'breaking' ? 'BREAKING' : changeType === 'added' ? 'NEW' : 'UPDATED';
  return { name, category, changeType, severity, badge, description };
}

function collectOperations(schema) {
  const roots = [
    ['query', schema.getQueryType()],
    ['mutation', schema.getMutationType()],
    ['subscription', schema.getSubscriptionType()],
  ];
  const operations = new Map();
  for (const [category, root] of roots) {
    if (!root) continue;
    for (const field of Object.values(root.getFields())) {
      operations.set(`${category}:${field.name}`, { category, field });
    }
  }
  return operations;
}

function collectNamedTypes(schema) {
  const operationRoots = new Set([
    schema.getQueryType()?.name,
    schema.getMutationType()?.name,
    schema.getSubscriptionType()?.name,
  ]);
  return new Map(
    Object.entries(schema.getTypeMap())
      .filter(([name]) => !name.startsWith('__') && !BUILT_IN_TYPES.has(name) && !operationRoots.has(name))
      .map(([name, type]) => [name, type]),
  );
}

function collectChanges(previousSnapshot, nextSnapshot) {
  const oldSchema = previousSnapshot ? unwrapSchema(previousSnapshot) : null;
  const nextSchema = unwrapSchema(nextSnapshot);
  const changes = [];

  const oldOperations = oldSchema ? collectOperations(oldSchema) : new Map();
  const newOperations = collectOperations(nextSchema);
  for (const [key, { category, field }] of newOperations) {
    const old = oldOperations.get(key);
    if (!old) {
      changes.push(change({
        name: field.name,
        category,
        changeType: 'added',
        severity: 'info',
        description: `Added ${category} ${field.name}.`,
      }));
      continue;
    }
    const args = argumentChanges(old.field, field);
    if (fieldSignature(old.field) !== fieldSignature(field)) {
      const returnTypeChanged = String(old.field.type) !== String(field.type);
      const details = [
        ...(returnTypeChanged ? [`return type changed from ${old.field.type} to ${field.type}`] : []),
        ...args.details,
        ...(old.field.description !== field.description ? ['description changed'] : []),
        ...(old.field.deprecationReason !== field.deprecationReason ? ['deprecation status changed'] : []),
      ];
      changes.push(change({
        name: field.name,
        category,
        changeType: 'updated',
        severity: returnTypeChanged || args.breaking ? 'breaking' : 'info',
        description: `Updated ${category} ${field.name}: ${details.join('; ')}.`,
      }));
    }
  }
  for (const [key, { category, field }] of oldOperations) {
    if (!newOperations.has(key)) {
      changes.push(change({
        name: field.name,
        category,
        changeType: 'removed',
        severity: 'breaking',
        description: `Removed ${category} ${field.name}.`,
      }));
    }
  }

  const oldTypes = oldSchema ? collectNamedTypes(oldSchema) : new Map();
  const newTypes = collectNamedTypes(nextSchema);
  for (const [name, type] of newTypes) {
    const oldType = oldTypes.get(name);
    if (!oldType) {
      changes.push(change({
        name,
        category: 'type',
        changeType: 'added',
        severity: 'info',
        description: `Added ${type.astNode?.kind?.replace('TypeDefinition', '').toLowerCase() ?? 'type'} ${name}.`,
      }));
      continue;
    }

    if (oldType.constructor !== type.constructor) {
      changes.push(change({
        name,
        category: 'type',
        changeType: 'updated',
        severity: 'breaking',
        description: `Changed ${name} from ${oldType.constructor.name} to ${type.constructor.name}.`,
      }));
      continue;
    }

    const oldFields = typeFields(oldType);
    const newFields = typeFields(type);
    for (const [fieldName, field] of Object.entries(newFields)) {
      const oldField = oldFields[fieldName];
      if (!oldField) {
        const requiredInput = isInputObjectType(type) && isNonNullType(field.type) && field.defaultValue == null;
        changes.push(change({
          name: `${name}.${fieldName}`,
          category: isInputObjectType(type) ? 'input-field' : 'type-field',
          changeType: 'added',
          severity: requiredInput ? 'breaking' : 'info',
          description: `Added ${isInputObjectType(type) ? 'input field' : 'field'} ${name}.${fieldName} (${field.type}).`,
        }));
        continue;
      }

      const args = argumentChanges(oldField, field);
      if (fieldSignature(oldField) !== fieldSignature(field)) {
        const returnTypeChanged = String(oldField.type) !== String(field.type);
        const details = [
          ...(returnTypeChanged ? [`type changed from ${oldField.type} to ${field.type}`] : []),
          ...(oldField.defaultValue !== field.defaultValue ? ['default value changed'] : []),
          ...args.details,
          ...(oldField.description !== field.description ? ['description changed'] : []),
          ...(oldField.deprecationReason !== field.deprecationReason ? ['deprecation status changed'] : []),
        ];
        changes.push(change({
          name: `${name}.${fieldName}`,
          category: isInputObjectType(type) ? 'input-field' : 'type-field',
          changeType: 'updated',
          severity: returnTypeChanged || args.breaking ? 'breaking' : 'info',
          description: `Updated field ${name}.${fieldName}: ${details.join('; ')}.`,
        }));
      }
    }

    for (const fieldName of Object.keys(oldFields)) {
      if (!newFields[fieldName]) {
        changes.push(change({
          name: `${name}.${fieldName}`,
          category: isInputObjectType(type) ? 'input-field' : 'type-field',
          changeType: 'removed',
          severity: 'breaking',
          description: `Removed field ${name}.${fieldName}.`,
        }));
      }
    }

    if (isEnumType(type) && isEnumType(oldType)) {
      const oldValues = new Set(oldType.getValues().map(({ name: value }) => value));
      const newValues = new Set(type.getValues().map(({ name: value }) => value));
      for (const value of newValues) {
        if (!oldValues.has(value)) {
          changes.push(change({
            name: `${name}.${value}`,
            category: 'enum-value',
            changeType: 'added',
            severity: 'info',
            description: `Added enum value ${name}.${value}.`,
          }));
        }
      }
      for (const value of oldValues) {
        if (!newValues.has(value)) {
          changes.push(change({
            name: `${name}.${value}`,
            category: 'enum-value',
            changeType: 'removed',
            severity: 'breaking',
            description: `Removed enum value ${name}.${value}.`,
          }));
        }
      }
    }
  }

  for (const [name, type] of oldTypes) {
    if (!newTypes.has(name)) {
      changes.push(change({
        name,
        category: 'type',
        changeType: 'removed',
        severity: 'breaking',
        description: `Removed type ${name}.`,
      }));
    }
  }

  return changes;
}

function entryKey(entry) {
  return [entry.name, entry.category, entry.changeType, entry.description].join('\u0000');
}

export function updateChangelog(previousSnapshot, nextSnapshot, previousChangelog, now = new Date()) {
  const timestamp = now.toISOString();
  const generated = previousSnapshot ? collectChanges(previousSnapshot, nextSnapshot) : [];
  const existing = new Map((previousChangelog?.entries ?? []).map((entry) => [entryKey(entry), entry]));
  const currentKeys = new Set();
  const additions = generated.map((item) => {
    const key = entryKey(item);
    currentKeys.add(key);
    const old = existing.get(key);
    return { ...item, firstPublishedAt: old?.firstPublishedAt ?? timestamp };
  });

  const retained = (previousChangelog?.entries ?? []).filter((entry) => {
    if (currentKeys.has(entryKey(entry))) return false;
    if (entry.severity === 'breaking') return true;
    const published = Date.parse(entry.firstPublishedAt);
    return Number.isFinite(published) && now.getTime() - published < SEVEN_DAYS_MS;
  });

  const entries = [...additions, ...retained].sort((a, b) =>
    b.firstPublishedAt.localeCompare(a.firstPublishedAt) || a.name.localeCompare(b.name),
  );
  return { version: 1, updatedAt: timestamp, entries };
}

export function isVisibleChangelogEntry(entry, now = new Date()) {
  if (entry.severity === 'breaking') return true;
  const published = Date.parse(entry.firstPublishedAt);
  return Number.isFinite(published) && now.getTime() - published < SEVEN_DAYS_MS;
}
