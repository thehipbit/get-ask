/**
 * The rules a commit message has to follow.
 *
 * The conventional commit rules are the ones this repository's history already
 * follows: a type, a colon, a subject. `feat:`, `docs:`, `fix:` and the rest.
 */
export default { extends: ['@commitlint/config-conventional'] };
