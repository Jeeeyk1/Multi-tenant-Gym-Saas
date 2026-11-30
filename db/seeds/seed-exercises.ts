/**
 * seed-exercises.ts
 *
 * Loads the exercise library from db/seeds/data/free-exercise-db.json (a committed copy of
 * yuhonas/free-exercise-db, public domain) into exercise_library. Re-running updates exercises in place,
 * matched on the dataset id, so library ids stay stable.
 *
 * Exercises listed in db/seeds/data/common-exercises.json are marked is_common and get their detailed
 * muscle group; every other exercise is reset to not common, so removing one from that file takes effect.
 *
 * Usage:
 *   pnpm seed:exercises
 */

import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const DATASET_PATH = path.resolve(__dirname, 'data/free-exercise-db.json');
const COMMON_PATH = path.resolve(__dirname, 'data/common-exercises.json');

interface RawExercise {
  id: string;
  name: string;
  category: string;
  level: string;
  equipment: string | null;
  force: string | null;
  mechanic: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  images: string[];
}

interface CommonExercise {
  id: string;
  name: string;
  /** Muscle-map clip key (MuscleGroup), or null for exercises without a clip. */
  muscleGroup: string | null;
}

/** "olympic weightlifting" → "OLYMPIC_WEIGHTLIFTING", matching the table's CHECK constraints. */
function toConstant(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, '_');
}

async function main() {
  const exercises: RawExercise[] = JSON.parse(fs.readFileSync(DATASET_PATH, 'utf8'));
  console.log(`Loaded ${exercises.length} exercises from ${path.relative(process.cwd(), DATASET_PATH)}.`);

  const common = new Map(
    (JSON.parse(fs.readFileSync(COMMON_PATH, 'utf8')) as CommonExercise[]).map((c) => [c.id, c]),
  );
  const unknown = [...common.keys()].filter((id) => !exercises.some((ex) => ex.id === id));
  if (unknown.length) throw new Error(`common-exercises.json lists ids missing from the dataset: ${unknown.join(', ')}`);

  const prisma = new PrismaClient();
  try {
    for (const ex of exercises) {
      const data = {
        name: ex.name.trim(),
        normalizedName: ex.name.toLowerCase().trim(),
        category: toConstant(ex.category),
        level: toConstant(ex.level),
        equipment: ex.equipment?.trim() || null,
        force: ex.force?.trim() || null,
        mechanic: ex.mechanic?.trim() || null,
        primaryMuscles: ex.primaryMuscles,
        secondaryMuscles: ex.secondaryMuscles,
        instructions: ex.instructions,
        imagePaths: ex.images,
        isCommon: common.has(ex.id),
        muscleGroup: common.get(ex.id)?.muscleGroup ?? null,
      };
      await prisma.libraryExercise.upsert({
        where: { sourceId: ex.id },
        create: { sourceId: ex.id, ...data },
        update: { ...data, updatedAt: new Date() },
      });
    }

    const byCategory = await prisma.libraryExercise.groupBy({ by: ['category'], _count: true });
    console.log('Done. Exercises per category:');
    for (const row of byCategory) console.log(`  ${row.category}: ${row._count}`);
    console.log(`Common exercises: ${common.size}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
