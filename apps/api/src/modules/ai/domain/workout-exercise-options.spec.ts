import { groupExerciseOptions, MAX_EXERCISES_PER_GROUP, type ExerciseOption } from './workout-exercise-options';

function ex(
  name: string,
  category: string,
  level: string,
  primaryMuscles: string[],
  equipment: string | null = 'dumbbell',
  isCommon = false,
): ExerciseOption {
  return { name, category, level, equipment, isCommon, primaryMuscles };
}

describe('groupExerciseOptions', () => {
  it('groups main-workout exercises by primary muscle and adds warm-up and stretch groups', () => {
    const groups = groupExerciseOptions([
      ex('Pushups', 'STRENGTH', 'BEGINNER', ['chest']),
      ex('Box Jump', 'PLYOMETRICS', 'BEGINNER', ['hamstrings']),
      ex('Jogging, Treadmill', 'CARDIO', 'BEGINNER', ['quadriceps']),
      ex('Chest Stretch on Stability Ball', 'STRETCHING', 'BEGINNER', ['chest']),
    ]);

    expect(groups).toEqual({
      chest: ['Pushups'],
      hamstrings: ['Box Jump'],
      'warm-up cardio': ['Jogging, Treadmill'],
      stretches: ['Chest Stretch on Stability Ball'],
    });
  });

  it('leaves out Olympic lifts and strongman events', () => {
    const groups = groupExerciseOptions([
      ex('Clean and Jerk', 'OLYMPIC_WEIGHTLIFTING', 'EXPERT', ['shoulders']),
      ex('Atlas Stones', 'STRONGMAN', 'EXPERT', ['lower back']),
    ]);

    expect(groups).toEqual({});
  });

  it('lists easier exercises first, then standard gym equipment, then by name', () => {
    const groups = groupExerciseOptions([
      ex('Zottman Curl', 'STRENGTH', 'EXPERT', ['biceps']),
      ex('Hammer Curls', 'STRENGTH', 'INTERMEDIATE', ['biceps']),
      ex('Dumbbell Bicep Curl', 'STRENGTH', 'BEGINNER', ['biceps']),
      ex('Band Curl', 'STRENGTH', 'BEGINNER', ['biceps'], 'bands'),
      ex('Barbell Curl', 'STRENGTH', 'BEGINNER', ['biceps'], 'barbell'),
    ]);

    expect(groups.biceps).toEqual(['Barbell Curl', 'Dumbbell Bicep Curl', 'Band Curl', 'Hammer Curls', 'Zottman Curl']);
  });

  it('caps each group', () => {
    const many = Array.from({ length: MAX_EXERCISES_PER_GROUP + 5 }, (_, i) =>
      ex(`Squat ${String(i).padStart(2, '0')}`, 'STRENGTH', 'BEGINNER', ['quadriceps']),
    );

    expect(groupExerciseOptions(many).quadriceps).toHaveLength(MAX_EXERCISES_PER_GROUP);
  });

  it('lists common exercises first and always includes them, even past the cap', () => {
    const others = Array.from({ length: MAX_EXERCISES_PER_GROUP }, (_, i) =>
      ex(`Anti-Gravity Press ${String(i).padStart(2, '0')}`, 'STRENGTH', 'BEGINNER', ['shoulders'], 'barbell'),
    );
    const common = [
      ex('Side Lateral Raise', 'STRENGTH', 'BEGINNER', ['shoulders'], 'dumbbell', true),
      ex('Face Pull', 'STRENGTH', 'INTERMEDIATE', ['shoulders'], 'cable', true),
    ];

    const shoulders = groupExerciseOptions([...others, ...common]).shoulders;

    expect(shoulders.slice(0, 2)).toEqual(['Side Lateral Raise', 'Face Pull']);
    expect(shoulders).toHaveLength(MAX_EXERCISES_PER_GROUP);
  });

  it('keeps every common exercise when they alone pass the cap', () => {
    const common = Array.from({ length: MAX_EXERCISES_PER_GROUP + 3 }, (_, i) =>
      ex(`Press ${String(i).padStart(2, '0')}`, 'STRENGTH', 'BEGINNER', ['shoulders'], 'dumbbell', true),
    );

    expect(groupExerciseOptions(common).shoulders).toHaveLength(MAX_EXERCISES_PER_GROUP + 3);
  });
});
