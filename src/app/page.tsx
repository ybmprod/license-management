"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { OnboardingWizard } from "@/components/OnboardingWizard";
import { ComplianceDashboard } from "@/components/ComplianceDashboard";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "SME_OWNER" | "ADMIN";
}

interface OrgState {
  id: string;
  onboardingCompleted: boolean;
}

export default function HomePage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [org, setOrg] = useState<OrgState | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      if (!res.ok) {
        setUser(null);
        setOrg(null);
        return;
      }
      const data = await res.json();
      setUser(data.user);
      setOrg(data.organization);
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setUser(null);
          setOrg(null);
          return;
        }
        const data = await res.json();
        if (!active) return;
        setUser(data.user);
        setOrg(data.organization);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setAuthError(null);

    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login" ? { email, password } : { name, email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error?.message || "Authentication failed");
        return;
      }

      await fetchSession();
    } catch {
      setAuthError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    if ("caches" in window) {
      const cacheKeys = await caches.keys();
      await Promise.all(cacheKeys.map((key) => caches.delete(key)));
    }
    setUser(null);
    setOrg(null);
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
          <BrandLogo />

          {user && (
            <nav className="flex items-center gap-3" aria-label="Primary navigation">
              {user.role === "ADMIN" && (
                <Link
                  href="/admin"
                  className="min-h-10 inline-flex items-center rounded-lg border border-emerald-700 px-3 py-1.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
                >
                  Admin Rules Console
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </nav>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
        {checkingAuth ? (
          <div className="mx-auto h-48 max-w-md animate-pulse rounded-2xl bg-slate-200" />
        ) : !user ? (
          <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            <h1 className="text-xl font-bold text-slate-900">
              {mode === "login" ? "Sign In To SME Comply" : "Create Your SME Account"}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Track ZIMRA, NSSA, EMA, PRAZ, POTRAZ, NEC, CIPZ &amp; City Council Renewals In One Place.
            </p>

            <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
              {mode === "register" && (
                <div>
                  <label htmlFor="auth-name" className="block text-sm font-medium text-slate-800">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium text-slate-800">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium text-slate-800">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base"
                />
              </div>

              {authError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                >
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-base font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {submitting
                  ? "Please wait..."
                  : mode === "login"
                  ? "Sign In"
                  : "Create Account"}
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  setAuthError(null);
                }}
                className="font-semibold text-emerald-800 underline"
              >
                {mode === "login" ? "Need An Account? Register" : "Already Registered? Sign In"}
              </button>

              {mode === "login" && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEmail("owner@hararehardware.co.zw");
                      setPassword("DemoSme123!");
                    }}
                    className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-50"
                  >
                    Demo SME
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail("admin@compliance.co.zw");
                      setPassword("Admin123!");
                    }}
                    className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-50"
                  >
                    Demo Admin
                  </button>
                </div>
              )}
            </div>
          </section>
        ) : !org?.onboardingCompleted && user.role !== "ADMIN" ? (
          <OnboardingWizard onComplete={fetchSession} />
        ) : user.role === "ADMIN" && !org ? (
          <section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 text-center">
            <h1 className="text-xl font-bold text-slate-900">Regulatory Admin Account</h1>
            <p className="mt-2 text-sm text-slate-600">
              Manage USD/ZiG exchange rates, Statutory Instrument JSON fee rules, and WhatsApp
              notification sweeps.
            </p>
            <Link
              href="/admin"
              className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Open Admin Rules Console
            </Link>
          </section>
        ) : (
          <ComplianceDashboard />
        )}
      </main>
    </div>
  );
}
