export interface RestAlertTarget {
  endsAt: string;
  nextExerciseName: string | null;
}

interface RestAlertApi {
  isAllowed: () => Promise<boolean>;
  schedule: (target: RestAlertTarget) => Promise<void>;
  cancel: () => Promise<void>;
}

/**
 * Keeps one scheduled alert in step with the latest wanted state. Every change runs after the previous one
 * finishes (one promise chain), and after each await it checks that its target is still the latest, so a
 * schedule that was overtaken by a cancel or a new time never goes through.
 */
export function createRestAlertScheduler(api: RestAlertApi) {
  let version = 0;
  let chain: Promise<void> = Promise.resolve();

  const apply = async (target: RestAlertTarget | null, mine: number) => {
    if (mine !== version) return;
    await api.cancel();
    if (!target || mine !== version) return;
    const allowed = await api.isAllowed();
    if (!allowed || mine !== version) return;
    await api.schedule(target);
  };

  return {
    sync(target: RestAlertTarget | null): Promise<void> {
      version += 1;
      const mine = version;
      chain = chain.then(() => apply(target, mine)).catch(() => {});
      return chain;
    },
  };
}
