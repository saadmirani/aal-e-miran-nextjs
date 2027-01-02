'use client';

import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { auth } from '@/lib/firebaseClient';
import { onIdTokenChanged } from 'firebase/auth';

const AuthContext = createContext();

async function refreshServerSession(firebaseUser) {
   const token = await firebaseUser.getIdToken();
   const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ token })
   });

   if (!response.ok) {
      let result = {};
      try {
         result = await response.json();
      } catch {
         // Keep the HTTP status as the surfaced error if the response isn't JSON.
      }
      throw new Error(result.error || `Failed to refresh server session (${response.status})`);
   }
}

export function AuthProvider({ children }) {
   const [isAdmin, setIsAdmin] = useState(false);
   const [loading, setLoading] = useState(true);
   const [reauthenticationRequired, setReauthenticationRequired] = useState(false);
   const [reauthenticationMessage, setReauthenticationMessage] = useState('');
   const [lastLoginEmail, setLastLoginEmail] = useState('');
   const [loginModalOpen, setLoginModalOpen] = useState(false);
   const reauthenticationRequiredRef = useRef(false);
   const openLoginModal = useCallback(() => setLoginModalOpen(true), []);
   const closeLoginModal = useCallback(() => setLoginModalOpen(false), []);

   useEffect(() => {
      // Check if user is logged in from localStorage
      const adminData = localStorage.getItem('adminData');
      setIsAdmin(!!adminData);
      if (adminData) {
         try {
            setLastLoginEmail(JSON.parse(adminData).email || '');
         } catch (error) {
            console.warn('Stored admin data is invalid:', error);
         }
      }

      const requireReauthentication = (message) => {
         const storedAdminData = localStorage.getItem('adminData');
         if (storedAdminData) {
            try {
               setLastLoginEmail(JSON.parse(storedAdminData).email || '');
            } catch (error) {
               console.warn('Stored admin data is invalid:', error);
            }
         }
         localStorage.removeItem('adminData');
         setIsAdmin(true);
         setReauthenticationMessage(message || 'Your session expired. Sign in again to continue.');
         reauthenticationRequiredRef.current = true;
         setReauthenticationRequired(true);
      };

      const handleSessionExpired = (event) => {
         if (!localStorage.getItem('adminData') && !reauthenticationRequiredRef.current) return;
         requireReauthentication(event.detail?.message);
      };
      window.addEventListener('auth:session-expired', handleSessionExpired);

      let initialAuthResolved = false;
      const finishInitialAuthCheck = () => {
         if (initialAuthResolved) return;
         initialAuthResolved = true;
         setLoading(false);
      };

      // Keep the HTTP-only server cookie in sync with Firebase's refreshed ID token.
      const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
         if (firebaseUser) {
            if (localStorage.getItem('adminData')) {
               try {
                  await refreshServerSession(firebaseUser);
               } catch (error) {
                  console.error('Failed to refresh server session:', error);
               }
            }
            finishInitialAuthCheck();
         } else {
            const stored = localStorage.getItem('adminData');
            if (stored) {
               requireReauthentication('Your session expired. Sign in again to continue.');
            } else if (!reauthenticationRequiredRef.current) {
               setIsAdmin(false);
            }
            fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
               .catch((error) => console.error('Failed to clear server session:', error));
            finishInitialAuthCheck();
         }
      });

      return () => {
         window.removeEventListener('auth:session-expired', handleSessionExpired);
         unsubscribe();
      };
   }, []);

   const login = (userData) => {
      localStorage.setItem('adminData', JSON.stringify(userData));
      setLastLoginEmail(userData.email || '');
      setIsAdmin(true);
      setReauthenticationMessage('');
      reauthenticationRequiredRef.current = false;
      setReauthenticationRequired(false);
      setLoginModalOpen(false);
   };

   const logout = () => {
      localStorage.removeItem('adminData');
      setIsAdmin(false);
      setReauthenticationMessage('');
      reauthenticationRequiredRef.current = false;
      setReauthenticationRequired(false);
      setLoginModalOpen(false);
   };

   return (
      <AuthContext.Provider value={{
         isAdmin,
         loading,
         login,
         logout,
         loginModalOpen,
         openLoginModal,
         closeLoginModal,
         reauthenticationRequired,
         reauthenticationMessage,
         lastLoginEmail
      }}>
         {children}
      </AuthContext.Provider>
   );
}

export function useAuth() {
   const context = useContext(AuthContext);
   if (!context) {
      throw new Error('useAuth must be used within AuthProvider');
   }
   return context;
}
