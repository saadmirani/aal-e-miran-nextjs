'use client';

import { useEffect, useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '@/lib/firebaseClient';
import { useAuth } from '@/context/AuthContext';

export default function AdminLoginForm({ initialEmail = '', notice = '', inModal = false, onClose }) {
   const { login } = useAuth();
   const [email, setEmail] = useState(initialEmail);
   const [password, setPassword] = useState('');
   const [error, setError] = useState('');
   const [isSubmitting, setIsSubmitting] = useState(false);
   const [showPassword, setShowPassword] = useState(false);

   useEffect(() => {
      if (initialEmail) setEmail((currentEmail) => currentEmail || initialEmail);
   }, [initialEmail]);

   const handleLogin = async (event) => {
      event.preventDefault();
      setError('');
      setIsSubmitting(true);

      try {
         const userCredential = await signInWithEmailAndPassword(auth, email, password);
         const token = await userCredential.user.getIdToken();
         const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ token }),
         });

         if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Failed to create session');
         }

         const data = await response.json();
         login({
            name: data.name,
            email: data.email,
            role: data.role,
            uid: data.uid
         });
      } catch (loginError) {
         setError(loginError.message || 'Invalid email or password');
         setIsSubmitting(false);
      }
   };

   return (
      <div className="login-wrapper login-form-scope">
         {onClose && (
            <button
               type="button"
               className="login-modal-close"
               onClick={onClose}
               aria-label="Close login"
            >
               &times;
            </button>
         )}
         <div className="login-card">
            <div className="login-header">
               <h1 id={inModal ? 'login-modal-heading' : 'admin-login-heading'}>Admin Login</h1>
               <p>Bazm-e-Ansaab Genealogy</p>
            </div>

            {notice && <p className="reauth-session-notice" role="status">{notice}</p>}

            <form onSubmit={handleLogin} className="login-form">
               <div className="form-group">
                  <label htmlFor={inModal ? 'reauth-email' : 'email'}>Email Address</label>
                  <div className="input-wrapper">
                     <span className="input-icon">✉️</span>
                     <input
                        id={inModal ? 'reauth-email' : 'email'}
                        name="email"
                        type="email"
                        placeholder="admin@example.com"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        autoComplete="username"
                        autoFocus={inModal}
                        required
                        disabled={isSubmitting}
                     />
                  </div>
               </div>

               <div className="form-group">
                  <label htmlFor={inModal ? 'reauth-password' : 'password'}>Password</label>
                  <div className="input-wrapper">
                     <span className="input-icon">🔒</span>
                     <input
                        id={inModal ? 'reauth-password' : 'password'}
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Enter your password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        autoComplete="current-password"
                        required
                        disabled={isSubmitting}
                     />
                     <button
                        type="button"
                        className="toggle-password"
                        onClick={() => setShowPassword(!showPassword)}
                        disabled={isSubmitting}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                     >
                        {showPassword ? '👁️' : '👁️‍🗨️'}
                     </button>
                  </div>
               </div>

               {error && (
                  <div className="error-message" role="alert">
                     <span className="error-icon">⚠️</span>
                     {error}
                  </div>
               )}

               <div className="forgot-password-link">
                  <a
                     href="/auth/forgot-password"
                     target={inModal ? '_blank' : undefined}
                     rel={inModal ? 'noreferrer' : undefined}
                  >
                     Forgot your password?
                  </a>
               </div>

               <button type="submit" className="login-button" disabled={isSubmitting}>
                  {isSubmitting ? (
                     <>
                        <span className="spinner"></span>
                        Logging in...
                     </>
                  ) : (
                     'Sign in'
                  )}
               </button>
            </form>

            <div className="login-footer">
               <p>🔐 Secure authentication powered by Firebase</p>
            </div>
         </div>
      </div>
   );
}
