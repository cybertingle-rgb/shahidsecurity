import 'dotenv/config';
import { seedRoadmap } from '../lib/seedRoadmap';

/**
 * CLI entry point for a host with shell access — see
 * src/learn-core/lib/seedRoadmap.ts for what this actually does. Run as:
 * pnpm db:learn:seed-roadmap
 */
async function main() {
  const result = await seedRoadmap();
  console.log(`Created ${result.stagesCreated.length} roadmap stage(s): ${result.stagesCreated.join(', ') || '(none — already seeded)'}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
