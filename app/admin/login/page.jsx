'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

export default function AdminLogin() {
   const router = useRouter();
   const { isAdmin, loading, reauthenticationRequired, openLoginModal } = useAuth();

   useEffect(() => {
      if (loading) return;

      if (!isAdmin || reauthenticationRequired) openLoginModal();
      router.replace('/');
   }, [isAdmin, loading, openLoginModal, reauthenticationRequired, router]);

   return null;
}
