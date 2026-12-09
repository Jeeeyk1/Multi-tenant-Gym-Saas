import { DietType } from '../../../common/enums';

/** What each diet type rules out, in words the model follows. Shared by meal plans and the coach chat. */
export const DIET_RULES: Record<DietType, string | null> = {
  [DietType.NONE]: null,
  [DietType.VEGETARIAN]: 'Vegetarian: no meat, poultry or fish. Eggs and dairy are fine.',
  [DietType.VEGAN]: 'Vegan: no animal products at all (no meat, fish, eggs, dairy or honey).',
  [DietType.HALAL]: 'Halal: no pork, no alcohol, and only halal meat.',
  [DietType.GLUTEN_FREE]: 'Gluten-free: no wheat, barley or rye (watch soy sauce and breading).',
};
