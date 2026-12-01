'use client';

import { cn } from '@/lib/utils';

const QUESTIONS = [
  'How many members joined this month?',
  'How many active members do we have?',
  'How many check-ins happened today?',
];
const TRENDS = 'Show me check-ins per day for the last 2 weeks.';
const REVENUE = 'How much revenue did we make this month?';

interface Props {
  canAskRevenue: boolean;
  disabled: boolean;
  onAsk: (question: string) => void;
}

/** Example questions to start a chat. */
export function SuggestedQuestions({ canAskRevenue, disabled, onAsk }: Props) {
  const questions = [...QUESTIONS, canAskRevenue ? REVENUE : TRENDS];
  return (
    <div className="w-full max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-3">
      {questions.map((q) => (
        <button
          key={q}
          type="button"
          onClick={() => onAsk(q)}
          disabled={disabled}
          className={cn(
            'flex items-start text-left px-4 py-3 rounded-md border border-border bg-surface transition',
            'text-sm font-medium text-foreground',
            'hover:border-primary/30 hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring',
            'disabled:opacity-50 disabled:cursor-not-allowed',
          )}
        >
          {q}
        </button>
      ))}
    </div>
  );
}
