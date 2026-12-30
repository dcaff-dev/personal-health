"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

type AuthFormProps = {
  mode: "sign-in" | "sign-up";
};

export default function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const isSignUp = mode === "sign-up";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setMessage("");

    try {
      if (isSignUp) {
        const result = await authClient.signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
        });

        if (result.error) {
          throw new Error(result.error.message || "Account creation failed.");
        }
      } else {
        const result = await authClient.signIn.email({
          email: email.trim(),
          password,
        });

        if (result.error) {
          throw new Error(result.error.message || "Login failed.");
        }
      }

      router.replace("/");
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        background: "#f5f6f8",
        color: "#172033",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: "420px",
          padding: "36px",
          background: "#ffffff",
          border: "1px solid #e6e9ef",
          borderRadius: "18px",
          boxShadow: "0 12px 40px rgba(20, 30, 50, 0.06)",
        }}
      >
        <div
          style={{
            fontSize: "13px",
            fontWeight: 700,
            letterSpacing: "2px",
            color: "#64748b",
            marginBottom: "12px",
          }}
        >
          PERSONAL TRACKER
        </div>

        <h1
          style={{
            fontSize: "29px",
            letterSpacing: "-1px",
            margin: "0 0 10px",
          }}
        >
          {isSignUp ? "Create your account." : "Welcome back."}
        </h1>

        <p
          style={{
            color: "#64748b",
            fontSize: "14px",
            lineHeight: 1.6,
            marginBottom: "28px",
          }}
        >
          {isSignUp
            ? "Set up your private workspace."
            : "Sign in to access your private workspace."}
        </p>

        <form
          onSubmit={handleSubmit}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          {isSignUp && (
            <label
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "7px",
                fontSize: "13px",
                fontWeight: 600,
              }}
            >
              Name
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                required
                maxLength={100}
                style={inputStyle}
              />
            </label>
          )}

          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "7px",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
              style={inputStyle}
            />
          </label>

          <label
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "7px",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={isSignUp ? "new-password" : "current-password"}
              minLength={8}
              required
              style={inputStyle}
            />
          </label>

          {message && (
            <div
              role="alert"
              style={{
                padding: "12px",
                borderRadius: "9px",
                background: "#fff1f0",
                color: "#a32620",
                fontSize: "13px",
              }}
            >
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              border: 0,
              borderRadius: "9px",
              padding: "14px",
              marginTop: "5px",
              background: loading ? "#8292ad" : "#263b68",
              color: "white",
              fontSize: "14px",
              fontWeight: 700,
              cursor: loading ? "wait" : "pointer",
            }}
          >
            {loading
              ? "Please wait..."
              : isSignUp
                ? "Create account"
                : "Sign in"}
          </button>
        </form>

        <p
          style={{
            marginTop: "24px",
            textAlign: "center",
            fontSize: "13px",
            color: "#64748b",
          }}
        >
          {isSignUp ? "Already have an account? " : "Need an account? "}

          <Link
            href={isSignUp ? "/auth/sign-in" : "/auth/sign-up"}
            style={{
              color: "#263b68",
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            {isSignUp ? "Sign in" : "Create one"}
          </Link>
        </p>
      </section>
    </main>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "12px",
  border: "1px solid #dce1e9",
  borderRadius: "8px",
  outline: "none",
  fontSize: "14px",
  background: "#ffffff",
  color: "#172033",
};