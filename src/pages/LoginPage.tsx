/**
 * Login route page rendering `LoginForm` inside `AuthShell`.
 */

import { Navigate } from "react-router-dom";
import { AuthShell } from "../components/auth/AuthShell";
import { LoginForm } from "../components/auth/LoginForm";
import { useAuthStore } from "../stores/authStore";

/**
 * Public `/login` route; redirects authenticated sessions directly to `/chat`.
 */
export function LoginPage() {
  const token = useAuthStore((state) => state.token);

  if (token) {
    return <Navigate to="/chat" replace />;
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to continue to your LumenChat workspace"
    >
      <LoginForm />
    </AuthShell>
  );
}
