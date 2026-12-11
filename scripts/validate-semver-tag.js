const SEMVER_IDENTIFIER = '(?:0|[1-9]\\d*|\\d*[A-Za-z-][0-9A-Za-z-]*)';
const SEMVER_TAG = new RegExp(
  `^v(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)`
  + `(?:-${SEMVER_IDENTIFIER}(?:\\.${SEMVER_IDENTIFIER})*)?`
  + '(?:\\+[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?$',
);

function isValidSemverTag(tag) {
  return typeof tag === 'string' && SEMVER_TAG.test(tag);
}

if (require.main === module) {
  const tag = process.argv[2] || '';

  if (!isValidSemverTag(tag)) {
    console.error(`Invalid release tag "${tag}". Use vMAJOR.MINOR.PATCH with optional SemVer pre-release or build metadata.`);
    process.exitCode = 1;
  } else {
    console.log(`Validated release tag: ${tag}`);
  }
}

module.exports = { isValidSemverTag };
