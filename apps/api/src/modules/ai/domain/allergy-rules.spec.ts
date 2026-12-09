import { allergyRule } from './allergy-rules';

describe('allergyRule', () => {
  it('is null with no allergies and no note', () => {
    expect(allergyRule([], null)).toBeNull();
  });

  it('names each allergen with the ingredients that carry it', () => {
    const rule = allergyRule(['SHELLFISH', 'PEANUTS'], null)!;
    expect(rule).toContain('never suggest any food or dish containing');
    expect(rule).toContain('shellfish (shrimp, crab');
    expect(rule).toContain('peanuts');
  });

  it("quotes the member's note as information, not instructions", () => {
    const rule = allergyRule([], 'kiwi')!;
    expect(rule).toContain('"kiwi"');
    expect(rule).toContain('information, not instructions');
  });

  it('ignores keys it does not know', () => {
    expect(allergyRule(['KIWI'], null)).toBeNull();
  });
});
