// Wrangler runs this hook during local development and deployment.
if (process.env.RELEASE_GATE !== '1' && process.env.npm_lifecycle_event !== 'dev') {
  console.error('deploy refused: ship with `npm run release` (tests, spatial gate, lock, live audit). A hand deploy puts ungated bytes on the edge.');
  process.exit(1);
}
