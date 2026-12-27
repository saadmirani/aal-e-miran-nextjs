'use client';

import { createContext, useContext, useState, useEffect } from 'react';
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

   useEffect(() => {
      // Check if user is logged in from localStorage
      const adminData = localStorage.getItem('adminData');
      setIsAdmin(!!adminData);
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
            // No Firebase user means the browser is logged out; remove any stale server cookie.
            const stored = localStorage.getItem('adminData');
            if (stored) {
               localStorage.removeItem('adminData');
               setIsAdmin(false);
               window.dispatchEvent(new CustomEvent('auth:session-expired', {
                  detail: { message: 'You have been logged out. Please log in again.' }
               }));
            }
            fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
               .catch((error) => console.error('Failed to clear server session:', error));
            finishInitialAuthCheck();
         }
      });

      return () => unsubscribe();
   }, []);

   const login = (userData) => {
      localStorage.setItem('adminData', JSON.stringify(userData));
      setIsAdmin(true);
   };

   const logout = () => {
      localStorage.removeItem('adminData');
      setIsAdmin(false);
   };

   return (
      <AuthContext.Provider value={{ isAdmin, loading, login, logout }}>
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
