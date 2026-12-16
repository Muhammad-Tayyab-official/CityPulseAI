import { useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCity } from "./store";
import { toast } from "sonner";

export function AuthPage() {
  const { configured, signIn, signUp } = useCity();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        await signUp(email.trim(), password, name.trim());
        toast.success("Account created.");
      } else {
        await signIn(email.trim(), password);
        toast.success("Signed in.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-5">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3 mb-8">
          <span className="brand-symbol"><img src="/logo-mark.svg" alt="" width={40} height={40} /></span>
          <div className="font-bold text-xl">
            CityPulse <span className="text-primary">AI</span>
            <p className="text-[10px] tracking-[.18em] text-muted-foreground font-semibold">
              URBAN INTELLIGENCE · SAHIWAL
            </p>
          </div>
        </div>
        <section className="panel p-7">
          <div className="flex items-center gap-2 text-primary mb-3">
            <ShieldCheck className="size-5" />
            <span className="text-xs font-semibold">Secure workspace</span>
          </div>
          <h1 className="text-2xl font-bold mb-2">
            {mode === "signin" ? "Sign in" : "Create your account"}
          </h1>
          <p className="text-sm text-muted-foreground mb-6">
            Report city issues and track resolutions in Sahiwal.
          </p>
          {!configured ? (
            <div className="info-note">
              Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your deployment environment before starting the application.
            </div>
          ) : (
            <form className="space-y-4" onSubmit={submit}>
              {mode === "signup" && (
                <div className="field">
                  <label htmlFor="auth-name">Full name</label>
                  <input
                    id="auth-name"
                    className="field-input"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                  />
                </div>
              )}
              <div className="field">
                <label htmlFor="auth-email">Email address</label>
                <input
                  id="auth-email"
                  className="field-input"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="auth-password">Password</label>
                <input
                  id="auth-password"
                  className="field-input"
                  type="password"
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  minLength={8}
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
              </div>
              <Button className="w-full" type="submit" disabled={busy}>
                {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
                <ArrowRight className="size-4" />
              </Button>
            </form>
          )}
          <div className="text-sm text-center text-muted-foreground mt-6">
            {mode === "signin" ? "New to CityPulse AI? " : "Already have an account? "}
            <button
              type="button"
              className="text-primary font-semibold hover:underline"
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            >
              {mode === "signin" ? "Create account" : "Sign in"}
            </button>
          </div>
        </section>
        <p className="text-[11px] text-muted-foreground text-center mt-5">
          Citizen accounts get instant issue reporting access.
        </p>
      </div>
    </main>
  );
}
