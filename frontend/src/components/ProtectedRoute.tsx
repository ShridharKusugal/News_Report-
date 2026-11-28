import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  roles?: string[];
}> = ({ children, roles }) => {
  const { user, loading, hasRole } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#07111F] flex items-center justify-center text-sm text-[#E8EDF3]">
        Authenticating FNN 24×7 credentials...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (roles && roles.length > 0 && !hasRole(...roles)) {
    return (
      <div className="min-h-screen bg-[#07111F] flex items-center justify-center p-6">
        <div className="max-w-md bg-[#0D1B2A] border border-[#D71920] p-6 text-center">
          <h2 className="text-xl font-bold text-white mb-2">Access Restricted</h2>
          <p className="text-sm text-[#E8EDF3]/80">
            Your account does not hold the required newsroom role ({roles.join(", ")}).
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
