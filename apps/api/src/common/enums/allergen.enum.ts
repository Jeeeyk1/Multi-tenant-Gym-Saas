/**
 * Common food allergens a member can mark on their profile (`member_profiles.allergies`). Meal plans and the
 * coach never suggest food containing them. The CHECK constraint in migration 0073 lists the same values.
 */
export enum Allergen {
  PEANUTS = 'PEANUTS',
  TREE_NUTS = 'TREE_NUTS',
  DAIRY = 'DAIRY',
  EGGS = 'EGGS',
  FISH = 'FISH',
  SHELLFISH = 'SHELLFISH',
  SOY = 'SOY',
  GLUTEN = 'GLUTEN',
  SESAME = 'SESAME',
}
