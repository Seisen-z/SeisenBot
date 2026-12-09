"use client";

import { useEffect } from "react";

// Retire token-bearing handoff links and remove their query before navigating.
export default function SetSessionPage() {
  useEffect(() => {
    window.history.replaceState(null, "", "/auth/set-session");
    window.location.replace("/login?error=session_handoff_expired");
  }, []);
  return <p>Starting a new Discord login?</p>;
}
