import type { Json, JsonObject } from '../json';

/**
 * Serializes JSON deterministically: object keys are sorted and there is no
 * whitespace, so equal values always produce equal strings (and hashes).
 */
export function encodeCanonicalJson(value: Json): string {
  if (isJsonArray(value)) {
    return `[${value.map(encodeCanonicalJson).join(',')}]`;
  }

  if (isJsonObject(value)) {
    return encodeCanonicalObject(value);
  }

  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error(`Cannot encode ${value}: JSON numbers must be finite.`);
  }

  return JSON.stringify(value);
}

function encodeCanonicalObject(value: JsonObject): string {
  const entries = Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${encodeCanonicalJson(value[key])}`);

  return `{${entries.join(',')}}`;
}

function isJsonArray(value: Json): value is ReadonlyArray<Json> {
  return Array.isArray(value);
}

function isJsonObject(value: Json): value is JsonObject {
  return value !== null && typeof value === 'object' && !isJsonArray(value);
}
