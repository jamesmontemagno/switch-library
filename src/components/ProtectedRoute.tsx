import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import type { ReactNode } from 'react';

interface ProtectedRouteProps {
  children: ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <p role="status" className="loading-container">Checking your session…</p>
    );
  }

  if (!isAuthenticated) {
    // Redirect to home page, preserving the intended destination
    return <Navigate to="/" state={{ from: location }} replace />;
  }

  return children;
}
