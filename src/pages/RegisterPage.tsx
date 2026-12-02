/**
 * Registration route page rendering `RegisterForm` inside `AuthShell`.
 */

import { Navigate } from "react-router-dom";
import { AuthShell } from "../components/auth/AuthShell";
import { RegisterForm } from "../components/auth/RegisterForm";
import { useAuthStore } from "../stores/authStore";

/**
 * Public `/register` route; redirects authenticated sessions directly to `/chat`.
 */
export function RegisterPage() {
  const token = useAuthStore((state) => state.token);

  if (token) {
    return <Navigate to="/chat" replace />;
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Join LumenChat for fast streaming AI conversations"
    >
      <RegisterForm />
    </AuthShell>
  );
}
