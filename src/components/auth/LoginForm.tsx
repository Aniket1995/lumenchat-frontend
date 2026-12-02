/**
 * Login form component with client validation, demo autofill, and inline errors.
 */

import { useState, type FormEvent } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { Alert, Box, Button, Link, Stack, TextField, Typography } from "@mui/material";
import { loginUser } from "../../api/auth";
import { queryClient } from "../../api/queryClient";
import { useAuthStore } from "../../stores/authStore";
import {
  DEMO_ACCOUNT_CREDENTIALS,
  extractErrorMessage,
  validateEmailInput,
} from "../../utils/authFormHelpers";
import { PasswordField } from "./PasswordField";

/**
 * Interactive login form handling `POST /api/v1/auth/login` and session hydration.
 */
export function LoginForm() {
  const navigate = useNavigate();
  const setToken = useAuthStore((state) => state.setToken);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleFillDemoAccount = () => {
    setEmail(DEMO_ACCOUNT_CREDENTIALS.email);
    setPassword(DEMO_ACCOUNT_CREDENTIALS.password);
    setEmailError(null);
    setPasswordError(null);
    setServerError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);

    const nextEmailError = validateEmailInput(email);
    const nextPasswordError = password.length === 0 ? "Password is required." : null;
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (nextEmailError || nextPasswordError) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await loginUser({
        email: email.trim().toLowerCase(),
        password,
      });
      setToken(response.access_token);
      queryClient.setQueryData(["me"], response.user);
      navigate("/chat", { replace: true });
    } catch (error) {
      setServerError(extractErrorMessage(error, "Unable to sign in. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Box component="form" onSubmit={handleSubmit} noValidate>
      <Stack spacing={2.25}>
        {serverError && (
          <Alert severity="error" role="alert">
            {serverError}
          </Alert>
        )}

        <TextField
          id="login-email"
          name="email"
          label="Email address"
          type="email"
          autoComplete="email"
          fullWidth
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (emailError) setEmailError(null);
          }}
          error={Boolean(emailError)}
          helperText={emailError}
        />

        <PasswordField
          id="login-password"
          name="password"
          label="Password"
          toggleLabel="password"
          autoComplete="current-password"
          fullWidth
          required
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (passwordError) setPasswordError(null);
          }}
          error={Boolean(passwordError)}
          helperText={passwordError}
        />

        <Button
          type="submit"
          variant="contained"
          color="primary"
          size="large"
          fullWidth
          disabled={isSubmitting}
        >
          {isSubmitting ? "Signing in..." : "Sign in"}
        </Button>

        <Button
          type="button"
          variant="outlined"
          color="inherit"
          size="small"
          fullWidth
          onClick={handleFillDemoAccount}
          disabled={isSubmitting}
          sx={{
            borderColor: "divider",
            color: "text.secondary",
            fontWeight: 500,
          }}
        >
          Fill Demo Account
        </Button>

        <Typography variant="body2" color="text.secondary" textAlign="center" sx={{ pt: 0.5 }}>
          Don&apos;t have an account?{" "}
          <Link component={RouterLink} to="/register" color="primary" underline="hover" fontWeight={600}>
            Create one
          </Link>
        </Typography>
      </Stack>
    </Box>
  );
}
