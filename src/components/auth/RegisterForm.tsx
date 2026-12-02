/**
 * Registration form component with username/password validation and inline server errors.
 */

import { useState, type FormEvent } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { Alert, Box, Button, Link, Stack, TextField, Typography } from "@mui/material";
import { registerUser } from "../../api/auth";
import { queryClient } from "../../api/queryClient";
import { useAuthStore } from "../../stores/authStore";
import { extractErrorMessage, validateEmailInput } from "../../utils/authFormHelpers";
import { PasswordField } from "./PasswordField";

/**
 * Interactive registration form handling `POST /api/v1/auth/register`.
 */
export function RegisterForm() {
  const navigate = useNavigate();
  const setToken = useAuthStore((state) => state.setToken);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateFields = (): boolean => {
    const trimmedUsername = username.trim();
    let nextUsernameError: string | null = null;
    if (trimmedUsername.length < 2 || trimmedUsername.length > 64) {
      nextUsernameError = "Username must be between 2 and 64 characters.";
    }

    const nextEmailError = validateEmailInput(email);

    let nextPasswordError: string | null = null;
    if (password.length < 8) {
      nextPasswordError = "Password must be at least 8 characters.";
    } else if (password.length > 128) {
      nextPasswordError = "Password must be at most 128 characters.";
    }

    const nextConfirmError =
      confirmPassword !== password ? "Passwords do not match." : null;

    setUsernameError(nextUsernameError);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    setConfirmError(nextConfirmError);

    return !(nextUsernameError || nextEmailError || nextPasswordError || nextConfirmError);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);

    if (!validateFields()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await registerUser({
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      setToken(response.access_token);
      queryClient.setQueryData(["me"], response.user);
      navigate("/chat", { replace: true });
    } catch (error) {
      setServerError(
        extractErrorMessage(error, "Unable to create account. Please try again."),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Box component="form" onSubmit={handleSubmit} noValidate>
      <Stack spacing={2}>
        {serverError && (
          <Alert severity="error" role="alert">
            {serverError}
          </Alert>
        )}

        <TextField
          id="register-username"
          name="username"
          label="Username"
          autoComplete="username"
          fullWidth
          required
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
            if (usernameError) setUsernameError(null);
          }}
          error={Boolean(usernameError)}
          helperText={usernameError}
        />

        <TextField
          id="register-email"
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
          id="register-password"
          name="password"
          label="Password"
          toggleLabel="password"
          autoComplete="new-password"
          fullWidth
          required
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (passwordError) setPasswordError(null);
          }}
          error={Boolean(passwordError)}
          helperText={passwordError ?? "Minimum 8 characters"}
        />

        <PasswordField
          id="register-confirm-password"
          name="confirmPassword"
          label="Confirm password"
          toggleLabel="confirm password"
          autoComplete="new-password"
          fullWidth
          required
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (confirmError) setConfirmError(null);
          }}
          error={Boolean(confirmError)}
          helperText={confirmError}
        />

        <Button
          type="submit"
          variant="contained"
          color="primary"
          size="large"
          fullWidth
          disabled={isSubmitting}
          sx={{ mt: 0.5 }}
        >
          {isSubmitting ? "Creating account..." : "Create account"}
        </Button>

        <Typography variant="body2" color="text.secondary" textAlign="center" sx={{ pt: 0.5 }}>
          Already have an account?{" "}
          <Link component={RouterLink} to="/login" color="primary" underline="hover" fontWeight={600}>
            Sign in
          </Link>
        </Typography>
      </Stack>
    </Box>
  );
}
