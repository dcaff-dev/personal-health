"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

export default function SessionControls() {
  const pathname = usePathname();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  if (pathname.startsWith("/auth")) {
    return null;
  }

  async function handleSignOut() {
    setLoading(true);
    setMessage("");

    try {
      const result = await authClient.signOut();

      if (result.error) {
        throw new Error(result.error.message || "Sign-out failed.");
      }

      router.replace("/auth/sign-in");
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not sign out."
      );
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        position: "fixed",
        top: "16px",
        right: "22px",
        zIndex: 100,
        display: "flex",
        alignItems: "center",
        gap: "10px",
      }}
    >
      {message && (
        <span style={{ fontSize: "12px", color: "#a32620" }}>
          {message}
        </span>
      )}

      <button
        type="button"
        onClick={handleSignOut}
        disabled={loading}
        style={{
          padding: "9px 14px",
          border: "1px solid #dce1e9",
          borderRadius: "8px",
          background: "#ffffff",
          color: "#263b68",
          fontSize: "12px",
          fontWeight: 700,
          cursor: loading ? "wait" : "pointer",
        }}
      >
        {loading ? "Signing out..." : "Sign out"}
      </button>
    </div>
  );
}