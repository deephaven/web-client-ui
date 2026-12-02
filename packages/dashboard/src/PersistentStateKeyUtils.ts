export type PersistentStateKey = string;

export const RELATIVE_KEY_ROOT = '.';

/** Separates the elements of a dhId */
export const DH_ID_SEPARATOR = '/';

/** Separates a key's dhId from its state type */
export const TYPE_SEPARATOR = '::';

/**
 * Replaces the key root at the start of a key with `.`
 * @param key The key to make relative
 * @param keyRoot The dhId the key is relative to
 * @returns The relative key, or the key unchanged if it isn't within the key root
 */
export function makeRelativeKey(
  key: PersistentStateKey,
  keyRoot: string | undefined
): PersistentStateKey {
  if (keyRoot != null && keyRoot !== '' && isKeyWithinRoot(key, keyRoot)) {
    return `${RELATIVE_KEY_ROOT}${key.slice(keyRoot.length)}`;
  }
  return key;
}

/**
 * Checks if a key is within a key root, i.e. it starts with `<keyRoot>/` or `<keyRoot>::`
 * @param key The key to check
 * @param keyRoot The key root to check against
 * @returns True if the key is within the key root
 */
export function isKeyWithinRoot(
  key: PersistentStateKey,
  keyRoot: string
): boolean {
  return (
    key.startsWith(`${keyRoot}${DH_ID_SEPARATOR}`) ||
    key.startsWith(`${keyRoot}${TYPE_SEPARATOR}`)
  );
}

/**
 * Checks if a key was saved relative to a key root, i.e. it starts with `./` or `.::`
 * @param key The key to check
 * @returns True if the key is relative
 */
export function isRelativeKey(key: PersistentStateKey): boolean {
  return isKeyWithinRoot(key, RELATIVE_KEY_ROOT);
}

/**
 * Replaces the `.` at the start of a relative key with the key root
 * @param key The key to expand
 * @param keyRoot The dhId the key is relative to
 * @returns The full key, or the key unchanged if it isn't relative
 * @throws If the key is relative and there is no key root to expand it with
 */
export function expandKey(
  key: PersistentStateKey,
  keyRoot: string | undefined
): PersistentStateKey {
  if (!isRelativeKey(key)) {
    return key;
  }
  if (keyRoot == null || keyRoot === '') {
    throw new Error(`Cannot expand relative key ${key} without a key root`);
  }
  return `${keyRoot}${key.slice(RELATIVE_KEY_ROOT.length)}`;
}
