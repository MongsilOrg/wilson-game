'use client';

import { useSession as useNextAuthSession } from 'next-auth/react';

export function useSession() {
  const { data: session, status } = useNextAuthSession();
  const user = session?.user;

  return {
    user,
    isAuthenticated: !!user,
    isLoading: status === 'loading',
    isVerified: user?.isVerified ?? false,
  };
}
