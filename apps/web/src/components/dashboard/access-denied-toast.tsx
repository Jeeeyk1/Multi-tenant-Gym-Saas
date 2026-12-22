'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/toast-provider';

/** After a redirect from a page the user can't open: says so once, then drops `?denied=` from the URL. */
export function AccessDeniedToast({ page }: { page: string }) {
  const toast = useToast();
  const router = useRouter();
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    toast.warning(`You don't have access to ${page}. Ask your gym owner if you need it.`);
    router.replace('/dashboard', { scroll: false });
  }, [page, router, toast]);

  return null;
}
