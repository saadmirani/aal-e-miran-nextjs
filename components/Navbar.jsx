'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { useMenu } from '@/context/MenuContext';
import { useAuth } from '@/context/AuthContext';
import { auth } from '@/lib/firebaseClient';
import './Navbar.css';

export default function Navbar() {
  const router = useRouter();
  const { isMenuOpen, toggleMenu } = useMenu();
  const { isAdmin, logout, openLoginModal } = useAuth();

  const handleLogout = async () => {
    try {
      logout();
      await signOut(auth);
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (error) {
      console.error('Logout failed:', error);
    } finally {
      router.push('/');
    }
  };

  return (
    <nav className="navbar">
      <div className="navbar-left">
        <button
          className="menu-toggle-btn"
          onClick={toggleMenu}
          aria-label="Toggle Menu"
        >
          <span className={`hamburger ${isMenuOpen ? 'open' : ''}`}>
            <span></span>
            <span></span>
            <span></span>
          </span>
        </button>

        <Link href="/" className="navbar-brand">
          <Image
            src="/Logo.jpeg"
            alt="Bazm-e-Ansaab Logo"
            width={42}
            height={42}
            className="navbar-logo"
            priority
          />
          <h1 className="navbar-title text-white">Bazm-e-Ansaab</h1>
        </Link>
      </div>
      <div className="navbar-right">
        <div className="navbar-actions">
          {isAdmin && (
            <Link href="/admin/dashboard" className="navbar-dashboard-btn" aria-label="Dashboard" title="Dashboard">
              <i className="fas fa-grip"></i>
              <span>Dashboard</span>
            </Link>
          )}

          {isAdmin ? (
            <button
              type="button"
              onClick={handleLogout}
              className="navbar-auth-btn"
              aria-label="Logout"
              title="Logout"
            >
              Logout
            </button>
          ) : (
            <button
              type="button"
              onClick={openLoginModal}
              className="navbar-auth-btn"
              aria-label="Login"
              title="Login"
            >
              Login
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
