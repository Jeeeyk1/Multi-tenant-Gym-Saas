import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { literalLikeText } from '../../../../common/prisma/like-pattern';

const LIBRARY_EXERCISE_SELECT = {
  id: true,
  name: true,
  category: true,
  level: true,
  equipment: true,
  primaryMuscles: true,
  isCommon: true,
  muscleGroup: true,
  imagePaths: true,
} satisfies Prisma.LibraryExerciseSelect;

export type LibraryExerciseRow = Prisma.LibraryExerciseGetPayload<{ select: typeof LIBRARY_EXERCISE_SELECT }>;

export interface LibrarySearch {
  search?: string;
  primaryMuscle?: string;
  category?: string;
  skip: number;
  take: number;
}

@Injectable()
export class ExerciseLibraryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Common exercises first, then by name. */
  async search(query: LibrarySearch): Promise<{ items: LibraryExerciseRow[]; total: number }> {
    const where: Prisma.LibraryExerciseWhereInput = {
      ...(query.search && { name: { contains: literalLikeText(query.search), mode: 'insensitive' } }),
      ...(query.primaryMuscle && { primaryMuscles: { has: query.primaryMuscle } }),
      ...(query.category && { category: query.category }),
    };
    const [items, total] = await Promise.all([
      this.prisma.libraryExercise.findMany({
        where,
        orderBy: [{ isCommon: 'desc' }, { name: 'asc' }],
        skip: query.skip,
        take: query.take,
        select: LIBRARY_EXERCISE_SELECT,
      }),
      this.prisma.libraryExercise.count({ where }),
    ]);
    return { items, total };
  }

  findByNormalizedNames(normalizedNames: string[]): Promise<(LibraryExerciseRow & { normalizedName: string })[]> {
    return this.prisma.libraryExercise.findMany({
      where: { normalizedName: { in: normalizedNames } },
      select: { ...LIBRARY_EXERCISE_SELECT, normalizedName: true },
    });
  }

  findByIds(ids: string[]): Promise<LibraryExerciseRow[]> {
    return this.prisma.libraryExercise.findMany({ where: { id: { in: ids } }, select: LIBRARY_EXERCISE_SELECT });
  }
}
