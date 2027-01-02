'use client';

import { useAuth } from '@/context/AuthContext';
import AdminLoginForm from '@/components/AdminLoginForm';

export default function SessionReauthModal() {
   const {
      loginModalOpen,
      closeLoginModal,
      reauthenticationRequired,
      reauthenticationMessage,
      lastLoginEmail
   } = useAuth();

   if (!reauthenticationRequired && !loginModalOpen) return null;

   return (
      <div
         className="session-reauth-overlay"
         role="dialog"
         aria-modal="true"
         aria-labelledby="login-modal-heading"
      >
         <AdminLoginForm
            initialEmail={lastLoginEmail}
            notice={reauthenticationRequired ? reauthenticationMessage : ''}
            onClose={reauthenticationRequired ? undefined : closeLoginModal}
            inModal
         />
      </div>
   );
}
