import type { ProfileUpdateData } from '../infrastructure/persistence/members.repository';
import type { UpsertMyProfileDto } from '../presentation/dto/upsert-my-profile.dto';
import { cleanAllergyNote } from '../domain/allergies';

/**
 * Copies the profile fields a DTO may set. Listed one by one so a new DTO field is
 * never written without a decision here. Health fields (healthCaution, consent) are
 * left to the caller because only the member themself may set them.
 */
export function profileUpdateFromDto(dto: UpsertMyProfileDto): ProfileUpdateData {
  return {
    age: dto.age,
    weightKg: dto.weightKg,
    targetWeightKg: dto.targetWeightKg,
    heightCm: dto.heightCm,
    sex: dto.sex,
    unitSystem: dto.unitSystem,
    fitnessGoal: dto.fitnessGoal,
    activityLevel: dto.activityLevel,
    daysPerWeek: dto.daysPerWeek,
    experienceLevel: dto.experienceLevel,
    preferredStyle: dto.preferredStyle,
    dietType: dto.dietType,
    injuries: dto.injuries,
    allergies: dto.allergies,
    allergyNote: dto.allergyNote === undefined ? undefined : cleanAllergyNote(dto.allergyNote),
    onboardingDone: dto.onboardingDone,
  };
}
