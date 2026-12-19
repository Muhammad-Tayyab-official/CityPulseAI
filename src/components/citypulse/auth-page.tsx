import { useState } from "react";
import { ArrowRight, ClipboardList, Eye, EyeOff, Loader2, Radio, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useCity } from "./store";
import { Leaves } from "./shell";
import { useUiEffects } from "./ui-effects";

// stages: indexes into STAGES that this role moves forward in the workflow
const ROLES = [
  { key: "citizen", label: "Citizen", db: "citizen", stages: [0], sub: "Report problems and follow them to a fix." },
  { key: "inspector", label: "Inspector", db: "field_inspector", stages: [0, 1, 5], sub: "Review reports and verify completed work." },
  { key: "crew", label: "Field Crew", db: "maintenance_worker", stages: [3, 4], sub: "Legacy access for existing field crew work records." },
  { key: "supervisor", label: "Supervisor", db: "department_admin", stages: [2], sub: "Manage verified issues and repair progress within your department." },
  { key: "admin", label: "Admin", db: "city_admin", stages: [0, 1, 2, 3, 4, 5, 6], sub: "Citywide oversight and staff accounts." },
] as const;
const STAGES = ["Reported", "Under review", "Verified", "Assigned", "In progress", "Resolved", "Complete"];

const FEATURES = [
  { icon: ClipboardList, title: "Report issues", text: "Submit pothole, lighting and road alerts in seconds." },
  { icon: Sparkles, title: "AI-powered triage", text: "Smart severity scoring and department routing." },
  { icon: Radio, title: "Live tracking", text: "Follow updates from submission to resolution." },
];

export function AuthPage() {
  const { configured, signIn, signUp, signOut } = useCity();
  useUiEffects("/login");
  const [roleKey, setRoleKey] = useState<(typeof ROLES)[number]["key"]>("citizen");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const current = ROLES.find(r => r.key === roleKey)!;
  const isCitizen = roleKey === "citizen";
  const signup = mode === "signup" && isCitizen;

  function pick(key: (typeof ROLES)[number]["key"]) {
    setRoleKey(key);
    if (key !== "citizen") setMode("signin");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      if (signup) {
        await signUp(email.trim(), password, name.trim());
        toast.success("Account created.");
      } else {
        await signIn(email.trim(), password);
        try { localStorage.setItem("cp-remember", remember ? "1" : "0"); sessionStorage.setItem("cp-alive", "1"); } catch { /* storage unavailable */ }
        if (supabase) {
          const { data } = await supabase.auth.getUser();
          if (data.user) {
            const { data: p } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
            if (p?.role && p.role !== current.db) {
              await signOut();
              throw new Error(`This is not a ${current.label} account. Choose the role your administrator gave you.`);
            }
          }
        }
        toast.success("Signed in.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    if (!isCitizen) { toast.info("Staff passwords are reset by your administrator. Ask them to set a new one."); return; }
    if (!email.trim()) { toast.error("Enter your email first."); return; }
    if (!supabase) return;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: window.location.origin });
    if (error) toast.error(error.message); else toast.success("If that email is registered, a reset link is on its way.");
  }

  return (
    <main className="auth-shell">
      <Leaves />
      <section className="auth-showcase" aria-label="About CityPulse AI">
        <div className="auth-lockup">
          <div className="hero-emblem-3d" aria-hidden="true"><img src="/logo-crest.svg" alt="" width={44} height={44} /></div>
          <div><strong>CityPulse AI</strong><span>URBAN INTELLIGENCE · SAHIWAL</span></div>
        </div>
        <h1>Welcome to CityPulse</h1>
        <div className="auth-features">
          {FEATURES.map(f => (
            <div key={f.title} data-tilt-3d className="minds-faculty-card group reveal-on-scroll">
              <span className="tilt-3d-glare" />
              <span className="squircle-tile group-hover:scale-[1.02]"><f.icon className="size-5" /></span>
              <div><strong>{f.title}</strong></div>
            </div>
          ))}
        </div>
        <div className="role-status" role="status" aria-live="polite">
          <div className="role-status-head">
            <div><strong>{current.label}</strong></div>
            <span className="role-badge">{current.label}</span>
          </div>
          <div className="stage-bar" aria-label="Workflow stages this role handles">
            {STAGES.map((s, i) => <span key={s} title={s} className={(current.stages as readonly number[]).includes(i) ? "on" : ""} />)}
          </div>
          <small className="stage-legend">Gold segments are the workflow stages this role moves forward.</small>
        </div>
      </section>

      <section className="auth-card card-dark" aria-label="Sign in">
        <div className="role-pills" role="radiogroup" aria-label="Account role">
          {ROLES.map(r => (
            <button key={r.key} type="button" role="radio" aria-checked={roleKey === r.key} className={`role-pill${roleKey === r.key ? " on" : ""}`} onClick={() => pick(r.key)}>
              {r.label}
            </button>
          ))}
        </div>
        <h2>{signup ? "Create your CityPulse AI account" : "Sign in to CityPulse AI"}</h2>
        <p className="auth-sub">{signup ? "Citizen accounts can report issues straight away." : "Use your assigned account or switch roles above."}</p>
        {!configured ? (
          <div className="info-note">Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY before starting the application.</div>
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            {signup && (
              <div className="field"><label htmlFor="auth-name">Full name</label>
                <input id="auth-name" className="field-input input-dark" autoComplete="name" required value={name} onChange={e => setName(e.target.value)} /></div>
            )}
            <div className="field"><label htmlFor="auth-email">Email address</label>
              <input id="auth-email" className="field-input input-dark" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
            <div className="field"><label htmlFor="auth-password">Password</label>
              <div className="pw-wrap">
                <input id="auth-password" className="field-input input-dark" type={show ? "text" : "password"} autoComplete={signup ? "new-password" : "current-password"} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} />
                <button type="button" className="pw-toggle" onClick={() => setShow(s => !s)} aria-label={show ? "Hide password" : "Show password"}>
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}<span>{show ? "Hide" : "Show"}</span>
                </button>
              </div></div>
            {!signup && (
              <div className="auth-row">
                <label className="remember"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> Remember me</label>
                <button type="button" className="auth-link" onClick={() => void forgot()}>Forgot password?</button>
              </div>
            )}
            <button className="btn-primary-gold" type="submit" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {busy ? "Please wait" : signup ? "Create account" : "Sign in"}
              {!busy && <ArrowRight className="size-4" />}
            </button>
          </form>
        )}
        <div className="auth-bottom">
          {isCitizen ? (
            <>{mode === "signin" ? "New to CityPulse AI? " : "Already have an account? "}
              <button type="button" className="auth-link" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>{mode === "signin" ? "Create account" : "Sign in"}</button>
              <small>Citizen accounts get instant issue reporting access.</small></>
          ) : (
            <>{current.label} accounts are created by an administrator.<small>Use the email and password you were given.</small></>
          )}
        </div>
      </section>
    </main>
  );
}
