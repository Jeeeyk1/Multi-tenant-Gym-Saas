import React from 'react';
import { RoutineBuilder } from '../../../components/workout/RoutineBuilder';
import { useCreateRoutine } from '../../../hooks/workouts';

export default function NewRoutineScreen() {
  const create = useCreateRoutine();
  return <RoutineBuilder routine={null} save={create} />;
}
