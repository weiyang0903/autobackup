"use client";

import { useState, type FormEvent } from "react";
import { Lock, User, Eye, EyeOff, Server } from "lucide-react";
import { message, request } from "@/components/client";
import { StatusAlert } from "@/components/StatusAlert";

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await request("auth/login", "POST", Object.fromEntries(new FormData(event.currentTarget)));
      location.replace("/");
    } catch (err) {
      setError(message(err));
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 flex flex-col items-center justify-center px-4 py-12 text-slate-800">
      <div className="flex items-center gap-2.5">
        <div className="rounded-xl bg-blue-600 p-2.5 text-white shadow-sm"><Server size={20} /></div>
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">AutoBackup</h1>
          <p className="text-[11px] text-slate-500">XAMPP MySQL Management</p>
        </div>
      </div>
      <h2 className="mt-4 mb-5 text-sm font-semibold">Sign in to your account</h2>
      <form onSubmit={submit} className="panel space-y-4 w-full max-w-md p-6 sm:p-8">
        {error && <StatusAlert type="error" message={error} />}
        <div>
          <label htmlFor="username" className="block font-medium mb-1">Username</label>
          <div className="relative">
            <User size={16} className="absolute left-3 top-2 text-slate-400" />
            <input id="username" name="username" autoComplete="username" required
              className="field pl-9" placeholder="Enter your username" />
          </div>
        </div>
        <div>
          <label htmlFor="password" className="block font-medium mb-1">Password</label>
          <div className="relative">
            <Lock size={16} className="absolute left-3 top-2 text-slate-400" />
            <input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password"
              required className="field px-9" placeholder="Enter your password" />
            <button type="button" onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"} className="absolute inset-y-0 right-3 text-slate-500">
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>
        <button className="action primary w-full py-2" disabled={loading}>{loading ? "Signing in..." : "Sign In"}</button>
        <p className="text-slate-500">First sign-in? Use the administrator credentials from the deployment guide and change your password.</p>
      </form>
    </main>
  );
}
