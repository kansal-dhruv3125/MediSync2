import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import AuthLayout from "../components/AuthLayout";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../lib/api";
import {
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
  validateSignup,
} from "../lib/validation";

const EMPTY_FORM = {
  username: "",
  email: "",
  password: "",
  confirmPassword: "",
};

export default function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [serverErrors, setServerErrors] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setServerErrors([]);

    const errors = validateSignup(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      await signup({
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      // Signup returns a token, so the user is signed in immediately.
      navigate("/dashboard", { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
        setServerErrors(error.errors);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start organising your medication schedule."
      footer={
        <p>
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <div className="alert alert--error" role="alert">
            <p>{formError}</p>
            {serverErrors.length > 0 ? (
              <ul>
                {serverErrors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="signup-username">Username</label>
          <input
            id="signup-username"
            name="username"
            type="text"
            autoComplete="username"
            placeholder="alice_01"
            value={form.username}
            onChange={handleChange}
            aria-invalid={Boolean(fieldErrors.username)}
            aria-describedby={fieldErrors.username ? "signup-username-error" : "signup-username-hint"}
            disabled={submitting}
          />
          {fieldErrors.username ? (
            <p className="field__error" id="signup-username-error">
              {fieldErrors.username}
            </p>
          ) : (
            <p className="field__hint" id="signup-username-hint">
              3–30 characters: letters, numbers and underscores.
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="signup-email">Email</label>
          <input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="alice@example.com"
            value={form.email}
            onChange={handleChange}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "signup-email-error" : undefined}
            disabled={submitting}
          />
          {fieldErrors.email ? (
            <p className="field__error" id="signup-email-error">
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="signup-password">Password</label>
          <input
            id="signup-password"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="Choose a password"
            value={form.password}
            onChange={handleChange}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? "signup-password-error" : "signup-password-hint"}
            disabled={submitting}
          />
          {fieldErrors.password ? (
            <p className="field__error" id="signup-password-error">
              {fieldErrors.password}
            </p>
          ) : (
            <p className="field__hint" id="signup-password-hint">
              At least {PASSWORD_MIN_LENGTH} characters, up to {PASSWORD_MAX_BYTES} bytes
              (accents and emoji count as several bytes).
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="signup-confirm">Confirm password</label>
          <input
            id="signup-confirm"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            placeholder="Repeat your password"
            value={form.confirmPassword}
            onChange={handleChange}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
            aria-describedby={fieldErrors.confirmPassword ? "signup-confirm-error" : undefined}
            disabled={submitting}
          />
          {fieldErrors.confirmPassword ? (
            <p className="field__error" id="signup-confirm-error">
              {fieldErrors.confirmPassword}
            </p>
          ) : null}
        </div>

        <button className="button button--primary" type="submit" disabled={submitting}>
          {submitting ? "Creating account…" : "Create account"}
        </button>
      </form>
    </AuthLayout>
  );
}
