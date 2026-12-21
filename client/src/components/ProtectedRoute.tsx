import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types';
import { ShieldAlert } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireRole?: UserRole;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, requireRole }) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center text-sm text-slate-400">
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireRole && user.role !== requireRole) {
    return (
      <div className="glass-panel mx-auto max-w-lg rounded-2xl p-8 text-center">
        <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-rose-400" />
        <h2 className="text-lg font-bold text-white">Access Restricted</h2>
        <p className="mt-2 text-sm text-slate-400">
          This area requires <span className="font-semibold text-emerald-400">{requireRole}</span>{' '}
          permissions. You are currently signed in as <span className="text-white">{user.role}</span>.
        </p>
      </div>
    );
  }

  return <>{children}</>;
};

