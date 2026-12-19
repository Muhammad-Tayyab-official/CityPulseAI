import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Trash2, KeyRound, UserPlus, Star } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useCity } from "./store";

type Staff = { id: string; email: string | null; full_name: string | null; role: string; department_id: string | null };
const LABEL: Record<string, string> = { field_inspector: "Inspector", maintenance_worker: "Field Crew" };

async function call(body: Record<string, unknown>) {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.functions.invoke("citypulse-admin-users", { body });
  if (error) {
    let msg = error.message;
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* keep default message */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

export function AdminAccounts() {
  const { departments, setDepartmentWorkerHead } = useCity();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [headBusy, setHeadBusy] = useState<string | null>(null);
  const [form, setForm] = useState({ full_name: "", email: "", password: "", role: "field_inspector", department_id: "" });
  const [pwFor, setPwFor] = useState<string | null>(null);
  const [newPw, setNewPw] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await call({ action: "list" });
      setStaff(res.staff ?? []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load staff accounts.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await call({ action: "create", ...form, department_id: form.department_id || null });
      toast.success(`${LABEL[form.role]} account created.`);
      setForm({ full_name: "", email: "", password: "", role: form.role, department_id: "" });
      await load();
    } catch (err) { toast.error(err instanceof Error ? err.message : "Could not create the account."); }
    finally { setBusy(false); }
  }

  async function remove(s: Staff) {
    if (!window.confirm(`Remove ${s.full_name || s.email}? They will no longer be able to sign in.`)) return;
    try {
      const res = await call({ action: "delete", id: s.id });
      toast.success(res.deactivated ? "Account has work history, so it was deactivated instead of deleted." : "Account deleted.");
      await load();
    } catch (err) { toast.error(err instanceof Error ? err.message : "Could not remove the account."); }
  }

  async function setPassword(s: Staff) {
    try {
      await call({ action: "set-password", id: s.id, password: newPw });
      toast.success("Password updated.");
      setPwFor(null); setNewPw("");
    } catch (err) { toast.error(err instanceof Error ? err.message : "Could not update the password."); }
  }

  async function toggleWorkerHead(s: Staff, isCurrentlyHead: boolean) {
    if (!s.department_id) {
      toast.error("Assign this Field Crew member to a department first.");
      return;
    }
    setHeadBusy(s.id);
    try {
      await setDepartmentWorkerHead({
        departmentId: s.department_id,
        workerId: isCurrentlyHead ? null : s.id,
      });
      toast.success(
        isCurrentlyHead
          ? "Removed Worker Head designation."
          : `${s.full_name || s.email} is now the department Worker Head.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update Worker Head.");
    } finally {
      setHeadBusy(null);
    }
  }

  return (
    <section className="panel card-elevated admin-accounts" style={{ marginBottom: 22 }}>
      <div className="panel-heading">
        <div>
          <h2>Staff accounts &amp; Worker Heads</h2>
          <p>Create Inspector and Field Crew accounts, and designate one Worker Head per department to receive verified work orders.</p>
        </div>
        <button type="button" className="btn-outline-lavender" onClick={() => void load()} aria-label="Refresh staff list">
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>
      <form className="admin-form" onSubmit={create}>
        <input className="field-input input-dark" placeholder="Full name" required value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} />
        <input className="field-input input-dark" type="email" placeholder="Email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
        <input className="field-input input-dark" type="text" placeholder="Password (min 8)" minLength={8} required autoComplete="off" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
        <select className="field-select" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} aria-label="Role">
          <option value="field_inspector">Inspector</option>
          <option value="maintenance_worker">Field Crew</option>
        </select>
        <select className="field-select" value={form.department_id} onChange={e => setForm({ ...form, department_id: e.target.value })} aria-label="Department">
          <option value="">No department</option>
          {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <button className="btn-lavender" type="submit" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />} Create account
        </button>
      </form>
      <div className="table-overflow">
        <table className="issues-table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th /></tr></thead>
          <tbody>
            {loading && <tr><td colSpan={5}><div className="skeleton" style={{ height: 18 }} /></td></tr>}
            {!loading && staff.length === 0 && <tr><td colSpan={5} className="text-xs text-muted-foreground">No inspector or field crew accounts yet.</td></tr>}
            {staff.map(s => {
              const dept = departments.find(d => d.id === s.department_id);
              const isHead = Boolean(dept && dept.worker_head_id === s.id);
              return (
                <tr key={s.id} className="group">
                  <td>
                    <strong>{s.full_name || "Unnamed"}</strong>
                    {isHead && <span className="cp-head-badge ml-2">Worker Head</span>}
                  </td>
                  <td>{s.email}</td>
                  <td>{LABEL[s.role] ?? s.role}</td>
                  <td>{dept?.name ?? "—"}</td>
                  <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                    {pwFor === s.id ? (
                      <span className="inline-flex gap-2">
                        <input className="field-input input-dark" style={{ width: 150, height: 32 }} placeholder="New password" minLength={8} value={newPw} onChange={e => setNewPw(e.target.value)} />
                        <button type="button" className="btn-lavender" disabled={newPw.length < 8} onClick={() => void setPassword(s)}>Save</button>
                        <button type="button" className="btn-outline-lavender" onClick={() => { setPwFor(null); setNewPw(""); }}>Cancel</button>
                      </span>
                    ) : (
                      <span className="inline-flex gap-2">
                        {s.role === "maintenance_worker" && s.department_id && (
                          <button
                            type="button"
                            className={`btn-outline-lavender ${isHead ? "cp-btn-gold-active" : ""}`}
                            disabled={headBusy === s.id}
                            onClick={() => void toggleWorkerHead(s, isHead)}
                            title={isHead ? "Remove Worker Head designation" : "Designate as department Worker Head"}
                          >
                            {headBusy === s.id ? <Loader2 className="size-3.5 animate-spin" /> : <Star className="size-3.5" />}
                            {isHead ? "Remove head" : "Set as head"}
                          </button>
                        )}
                        <button type="button" className="btn-outline-lavender" onClick={() => setPwFor(s.id)}><KeyRound className="size-4" /> Password</button>
                        <button type="button" className="btn-outline-lavender danger" onClick={() => void remove(s)}><Trash2 className="size-4" /> Remove</button>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
