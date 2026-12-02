export function omitKey<Key extends string | number, Value>(
  record: Record<Key, Value>,
  key: Key,
): Record<Key, Value> {
  const next = { ...record };
  delete next[key];
  return next;
}
