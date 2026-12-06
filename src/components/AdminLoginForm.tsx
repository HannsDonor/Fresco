"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { User, LockKeyhole, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { AdminNotice } from "./admin/AdminUI";

const subscribeHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export default function AdminLoginForm() {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeHydration, clientReady, serverReady);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);



  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError("Please enter your username and password.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setError(data?.error ?? "Login failed. Please try again.");
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const inputClasses =
    "admin-login-input";

  return (
    <form data-cy="login-form" data-ready={ready} onSubmit={handleSubmit} className="admin-login-form" aria-busy={loading}>
      {error ? (
        <AdminNotice type="error">{error}</AdminNotice>
      ) : null}

      <div>
        <label
          htmlFor="username"
          className="mb-2 block text-sm font-semibold text-slate-700"
        >
          Username
        </label>
        <div className="admin-login-field">
          <User className="admin-login-field-icon" aria-hidden="true" />
          <input
            data-cy="username"
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            placeholder="Enter your username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className={inputClasses}
            aria-invalid={Boolean(error)}
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="password"
          className="mb-2 block text-sm font-semibold text-slate-700"
        >
          Password
        </label>
        <div className="admin-login-field">
          <LockKeyhole className="admin-login-field-icon" aria-hidden="true" />
          <input
            data-cy="password"
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={inputClasses}
            aria-invalid={Boolean(error)}
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="admin-password-toggle"
          >
            {showPassword ? (
              <EyeOff className="h-5 w-5" />
            ) : (
              <Eye className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      <button
        data-cy="login-button"
        type="submit"
        disabled={loading}
        aria-busy={loading}
        className="admin-button admin-button-primary"
      >
        {loading ? (
          <>
            <LoaderCircle className="h-5 w-5 animate-spin" />
            Signing in...
          </>
        ) : (
          "Sign In"
        )}
      </button>
    </form>
  );
}
