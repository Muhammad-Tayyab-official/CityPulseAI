import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { toast } from "sonner";
import {
  isSupabaseConfigured,
  ISSUE_MEDIA_BUCKET,
  supabase,
} from "@/lib/supabase";
import { buildSlaAlertNotifications, type CityNotification, type Issue, type Role, type Category, type Severity, type Status } from "@/lib/citypulse/model";

type Profile = { id: string; full_name: string | null; role: string; department_id: string | null };
type DbIssue = {
  id: string; reference_code: string; reported_by: string; category: string;
  title: string; description: string; address: string | null; latitude: number | null;
  longitude: number | null; severity: string; status: string; created_at: string;
  assigned_department_id: string | null; is_verified: boolean;
};
interface CityState {
  issues: Issue[];
  role: Role;
  setRole: (role: Role) => void;
  addIssue: (issue: Issue) => Promise<Issue>;
  updateIssue: (issue: Issue) => Promise<void>;
  assignIssue: (input: { issueId: string; departmentId: string; assignedTo: string; instructions?: string; dueAt?: string }) => Promise<void>;
  search: string;
  setSearch: (search: string) => void;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  profileError: string | null;
  authLoading: boolean;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshIssues: () => Promise<void>;
  notifications: CityNotification[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}
const CityContext = createContext<CityState | null>(null);

const roleFromDb: Record<string, Role> = {
  citizen: "Citizen",
  field_inspector: "Field Inspector",
  maintenance_worker: "Maintenance Worker",
  department_admin: "Department Administrator",
  city_admin: "City Administrator",
};
const categoryToDb: Record<Category, string> = {
  "Road damage": "road_damage",
  "Waste accumulation": "waste",
  "Streetlight failure": "streetlight",
  "Water & drainage": "drainage",
  "Road obstruction": "road_obstruction",
  "Infrastructure damage": "other",
};
const categoryFromDb: Record<string, Category> = {
  pothole: "Road damage", road_damage: "Road damage", waste: "Waste accumulation",
  streetlight: "Streetlight failure", water_leakage: "Water & drainage",
  drainage: "Water & drainage", road_obstruction: "Road obstruction", other: "Infrastructure damage",
};
const statusToDb: Record<Status, string> = {
  Reported: "reported", "Under Review": "under_review", Verified: "verified",
  Assigned: "assigned", "In Progress": "in_progress", Resolved: "resolved",
  "Verified Complete": "verified_complete",
};
const statusFromDb: Record<string, Status> = {
  reported: "Reported", under_review: "Under Review", verified: "Verified",
  assigned: "Assigned", in_progress: "In Progress", resolved: "Resolved",
  verified_complete: "Verified Complete", rejected: "Reported",
};
const severityToDb: Record<Severity, string> = { Low: "low", Medium: "medium", High: "high" };
const severityFromDb: Record<string, Severity> = { low: "Low", medium: "Medium", high: "High", critical: "High", unassessed: "Medium" };

function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, encoded] = dataUrl.split(",");
  const mime = meta?.match(/data:(.*?);base64/)?.[1] ?? "image/jpeg";
  const bytes = Uint8Array.from(atob(encoded ?? ""), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: mime });
}
function extensionFor(mime: string) {
  return mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
}

export function CityProvider({ children }: { children: ReactNode }) {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dbNotifications, setDbNotifications] = useState<CityNotification[]>([]);
  const [acknowledgedSlaIds, setAcknowledgedSlaIds] = useState<Set<string>>(() => new Set());

  const role: Role = roleFromDb[profile?.role ?? ""] ?? "Citizen";
  const setRole = (_role: Role) => {
    // Roles are assigned by an authorized administrator in the database, never by the client.
    toast.info("Your access role is managed by the CityPulse administrator.");
  };

  const loadProfile = useCallback(async (currentUser: User | null) => {
    if (!supabase || !currentUser) { setProfile(null); setProfileError(null); return; }
    const { data, error } = await supabase.from("profiles")
      .select("id,full_name,role,department_id").eq("id", currentUser.id).maybeSingle();
    if (error) {
      console.error("Profile load failed", error);
      setProfile(null);
      setProfileError(`Could not load your access profile: ${error.message}`);
      return;
    }
    if (!data) {
      setProfile(null);
      setProfileError("No CityPulse profile exists for this account. Ask the City Administrator to provision this user's profile.");
      return;
    }
    setProfile(data as Profile);
    setProfileError(null);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!supabase || !session?.user?.id) { setDbNotifications([]); return; }
    const { data, error } = await supabase
      .from("notifications")
      .select("id,user_id,issue_id,title,message,read_at,created_at")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) {
      console.warn("Notifications could not be loaded", error.message);
      return;
    }
    setDbNotifications(
      (data ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id,
        issueId: row.issue_id,
        title: row.title,
        message: row.message,
        readAt: row.read_at,
        createdAt: row.created_at,
        category: "workflow",
        tone: "info",
        targetRoute: "/issues",
      }))
    );
  }, [session?.user?.id]);

  const refreshIssues = useCallback(async () => {
    if (!supabase || !session) { setIssues([]); return; }
    const { data, error } = await supabase.from("issues")
      .select("id,reference_code,reported_by,category,title,description,address,latitude,longitude,severity,status,created_at,assigned_department_id,is_verified")
      .order("created_at", { ascending: false }).limit(500);
    if (error) { toast.error(`Could not load reports: ${error.message}`); return; }
    const rows = (data ?? []) as DbIssue[];
    const ids = rows.map((row) => row.id);
    const assigneeNames = new Map<string, string>();
    const assigneeByIssue = new Map<string, string>();
    const latestAssignmentByIssue = new Map<
      string,
      { id: string; department_id: string | null; assigned_to: string | null; status: string; due_at: string | null }
    >();
    if (profile?.role && profile.role !== "citizen" && ids.length) {
      const { data: assignmentRows } = await supabase.from("assignments")
        .select("id,issue_id,department_id,assigned_to,status,due_at,created_at")
        .in("issue_id", ids).neq("status", "cancelled")
        .order("created_at", { ascending: false });
      assignmentRows?.forEach((assignment) => {
        if (!latestAssignmentByIssue.has(assignment.issue_id)) {
          latestAssignmentByIssue.set(assignment.issue_id, {
            id: assignment.id,
            department_id: assignment.department_id,
            assigned_to: assignment.assigned_to,
            status: assignment.status,
            due_at: assignment.due_at,
          });
        }
      });
      const assigneeIds = [
        ...new Set(
          [...latestAssignmentByIssue.values()]
            .map((a) => a.assigned_to)
            .filter((id): id is string => Boolean(id))
        ),
      ];
      if (assigneeIds.length) {
        const { data: staffProfiles } = await supabase.from("profiles")
          .select("id,full_name").in("id", assigneeIds);
        staffProfiles?.forEach((staff) => assigneeNames.set(staff.id, staff.full_name?.trim() || `Staff · ${staff.id.slice(0, 8)}`));
      }
      latestAssignmentByIssue.forEach((assignment, issueId) => {
        if (!assignment.assigned_to) return;
        const name = assigneeNames.get(assignment.assigned_to);
        if (name) assigneeByIssue.set(issueId, name);
      });
    }
    const departmentIds = [...new Set(rows.map((row) => row.assigned_department_id).filter((id): id is string => Boolean(id)))];
    const departmentNames = new Map<string, string>();
    if (departmentIds.length) {
      const { data: departments } = await supabase.from("departments").select("id,name").in("id", departmentIds);
      departments?.forEach((department) => departmentNames.set(department.id, department.name));
    }
    let media: { issue_id: string; storage_path: string; media_stage: string }[] = [];
    if (ids.length) {
      const { data: mediaRows } = await supabase.from("issue_media")
        .select("issue_id,storage_path,media_stage").in("issue_id", ids).order("created_at", { ascending: true });
      media = mediaRows ?? [];
    }
    const signedByPath = new Map<string, string>();
    if (media.length) {
      const paths = media.map((item) => item.storage_path);
      const { data: signed } = await supabase.storage.from(ISSUE_MEDIA_BUCKET).createSignedUrls(paths, 3600);
      signed?.forEach((item, index) => { if (item.signedUrl) signedByPath.set(paths[index]!, item.signedUrl); });
    }
    const mediaByIssue = new Map<string, string>();
    const afterMediaByIssue = new Map<string, string>();
    media.forEach((item) => {
      const url = signedByPath.get(item.storage_path);
      if (!url) return;
      if (item.media_stage === "after_repair") afterMediaByIssue.set(item.issue_id, url);
      else if (!mediaByIssue.has(item.issue_id)) mediaByIssue.set(item.issue_id, url);
    });
    const notesByIssue = new Map<string, string[]>();
    if (ids.length) {
      const [maintenanceNotes, inspectionNotes] = await Promise.all([
        supabase.from("maintenance_updates").select("issue_id,note,created_at").in("issue_id", ids).order("created_at", { ascending: true }),
        supabase.from("inspections").select("issue_id,findings,inspected_at").in("issue_id", ids).order("inspected_at", { ascending: true }),
      ]);
      maintenanceNotes.data?.forEach((row) => {
        if (!row.note) return;
        notesByIssue.set(row.issue_id, [...(notesByIssue.get(row.issue_id) ?? []), row.note]);
      });
      inspectionNotes.data?.forEach((row) => {
        if (!row.findings) return;
        notesByIssue.set(row.issue_id, [...(notesByIssue.get(row.issue_id) ?? []), row.findings]);
      });
    }
    setIssues(rows.map((row) => {
      const latestAssignment = latestAssignmentByIssue.get(row.id);
      return {
        dbId: row.id,
        reporterId: row.reported_by,
        id: row.reference_code,
        title: row.title,
        description: row.description,
        category: categoryFromDb[row.category] ?? "Infrastructure damage",
        severity: severityFromDb[row.severity] ?? "Medium",
        status: statusFromDb[row.status] ?? "Reported",
        location: row.address ?? "Sahiwal",
        lat: row.latitude ?? Number.NaN,
        lng: row.longitude ?? Number.NaN,
        createdAt: row.created_at,
        department: row.assigned_department_id ? (departmentNames.get(row.assigned_department_id) ?? "") : "",
        assignee: assigneeByIssue.get(row.id) ?? "",
        notes: notesByIssue.get(row.id) ?? [],
        ...(row.assigned_department_id || latestAssignment?.department_id
          ? { departmentId: row.assigned_department_id ?? latestAssignment?.department_id ?? undefined }
          : {}),
        ...(latestAssignment
          ? {
              assignmentId: latestAssignment.id,
              assignmentStatus: latestAssignment.status,
              assignedToId: latestAssignment.assigned_to ?? undefined,
              dueAt: latestAssignment.due_at,
            }
          : {}),
        ...(mediaByIssue.get(row.id) ? { photo: mediaByIssue.get(row.id) } : {}),
        ...(afterMediaByIssue.get(row.id) ? { afterPhoto: afterMediaByIssue.get(row.id) } : {}),
      };
    }));
  }, [session, profile?.role]);

  useEffect(() => {
    if (!supabase) { setAuthLoading(false); return; }
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      await loadProfile(data.session?.user ?? null);
      if (alive) setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (!nextSession) { setProfile(null); setProfileError(null); setIssues([]); }
      else {
        // Avoid briefly rendering a Citizen workspace while a staff profile is loading.
        setAuthLoading(true);
        setTimeout(() => {
          void loadProfile(nextSession.user).finally(() => setAuthLoading(false));
        }, 0);
      }
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, [loadProfile]);

  useEffect(() => {
    if (!session || !supabase) { setIssues([]); setDbNotifications([]); return; }
    void refreshIssues();
    void refreshNotifications();
    const channel = supabase.channel("citypulse-live-issues")
      .on("postgres_changes", { event: "*", schema: "public", table: "issues" }, () => { void refreshIssues(); void refreshNotifications(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "assignments" }, () => { void refreshIssues(); void refreshNotifications(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${session.user.id}` }, () => { void refreshNotifications(); })
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [session?.user.id, refreshIssues, refreshNotifications]);

  const signIn = async (email: string, password: string) => {
    if (!supabase) throw new Error("Supabase is not configured. Add the VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY environment variables.");
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw error;
    if (data.user) await loadProfile(data.user);
  };
  const signUp = async (email: string, password: string, fullName: string) => {
    if (!supabase) throw new Error("Supabase is not configured.");
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: { full_name: fullName.trim() } },
    });
    if (error) throw error;
    // Supabase may return a successful-looking response for an already-registered
    // email when email-enumeration protection is enabled. Detect that case so the
    // UI does not tell the user a duplicate account was created.
    if (data.user && (data.user.identities?.length ?? 0) === 0) {
      throw new Error("An account with this email already exists. Please sign in instead.");
    }
  };
  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };

  const addIssue = async (issue: Issue): Promise<Issue> => {
    if (!supabase || !user) throw new Error("Please sign in before submitting a report.");
    let storagePath: string | null = null;
    if (issue.photo) {
      const blob = dataUrlToBlob(issue.photo);
      storagePath = `${user.id}/${crypto.randomUUID()}.${extensionFor(blob.type)}`;
      const upload = await supabase.storage.from(ISSUE_MEDIA_BUCKET).upload(storagePath, blob, {
        contentType: blob.type, upsert: false,
      });
      if (upload.error) throw new Error(`Photo upload failed (${upload.error.code ?? "storage"}): ${upload.error.message}${upload.error.hint ? ` · ${upload.error.hint}` : ""}`);
    }
    const { data, error } = await supabase.from("issues").insert({
      reported_by: user.id,
      category: categoryToDb[issue.category],
      title: issue.title,
      description: issue.description,
      address: issue.location,
      latitude: issue.lat,
      longitude: issue.lng,
      severity: severityToDb[issue.severity],
      status: "reported",
    }).select("id,reference_code").single();
    if (error) {
      if (storagePath) await supabase.storage.from(ISSUE_MEDIA_BUCKET).remove([storagePath]);
      throw new Error(`Report database insert failed (${error.code ?? "database"}): ${error.message}${error.details ? ` · ${error.details}` : ""}${error.hint ? ` · ${error.hint}` : ""}`);
    }
    if (storagePath) {
      const mediaInsert = await supabase.from("issue_media").insert({
        issue_id: data.id, uploaded_by: user.id, storage_path: storagePath,
        media_type: "image", media_stage: "report",
      });
      if (mediaInsert.error) throw new Error(`Report was created as ${data.reference_code}, but photo metadata could not be saved (${mediaInsert.error.code ?? "database"}): ${mediaInsert.error.message}${mediaInsert.error.details ? ` · ${mediaInsert.error.details}` : ""}${mediaInsert.error.hint ? ` · ${mediaInsert.error.hint}` : ""}`);
    }
    await refreshIssues();
    return { ...issue, id: data.reference_code };
  };

  const updateIssue = async (issue: Issue) => {
    if (!supabase || !user) throw new Error("Please sign in.");
    const { data: current, error: findError } = await supabase.from("issues")
      .select("id,status,category,severity")
      .eq("reference_code", issue.id).single();
    if (findError) throw findError;

    const previousNotes = issues.find((item) => item.id === issue.id)?.notes ?? [];
    const newNote = issue.notes.length > previousNotes.length ? issue.notes.at(-1) : undefined;
    const statusChanged = statusToDb[issue.status] !== current.status;
    const isNewVerification = issue.status === "Verified" && current.status !== "verified";

    // Verification is a single database operation: it records the inspector,
    // marks the issue verified, and routes it to the responsible department.
    if (isNewVerification) {
      const { error: verifyError } = await supabase.rpc("verify_citypulse_issue", {
        p_issue_id: current.id,
        p_findings: newNote ?? null,
      });
      if (verifyError) throw new Error(`Verification failed: ${verifyError.message}${verifyError.details ? ` · ${verifyError.details}` : ""}${verifyError.hint ? ` · ${verifyError.hint}` : ""}`);
    }

    const update: Record<string, unknown> = {
      severity: severityToDb[issue.severity],
      category: categoryToDb[issue.category],
      address: issue.location,
      latitude: Number.isFinite(issue.lat) ? issue.lat : null,
      longitude: Number.isFinite(issue.lng) ? issue.lng : null,
    };
    if (!isNewVerification) update.status = statusToDb[issue.status];
    const { error } = await supabase.from("issues").update(update).eq("id", current.id);
    if (error) throw error;

    if (!isNewVerification) {
      if (profile?.role === "field_inspector" && (Boolean(newNote) || (statusChanged && issue.status === "Under Review"))) {
        const { error: inspectionError } = await supabase.from("inspections").insert({
          issue_id: current.id, inspector_id: user.id, findings: newNote ?? null, is_genuine: true,
        });
        if (inspectionError) throw new Error(`Inspection record could not be saved: ${inspectionError.message}`);
      } else if (["maintenance_worker", "department_admin", "city_admin"].includes(profile?.role ?? "") && (Boolean(newNote) || statusChanged)) {
        const { error: noteError } = await supabase.from("maintenance_updates").insert({
          issue_id: current.id,
          updated_by: user.id,
          status: statusToDb[issue.status],
          note: newNote ?? null,
        });
        if (noteError) throw new Error(`Work update could not be saved: ${noteError.message}`);
      }
    }

    // Keep the assignment lifecycle synchronized with the issue lifecycle.
    if (profile?.role === "maintenance_worker" && ["In Progress", "Resolved"].includes(issue.status)) {
      const assignmentStatus = issue.status === "Resolved" ? "completed" : "in_progress";
      const { error: assignmentError } = await supabase.from("assignments")
        .update({ status: assignmentStatus })
        .eq("issue_id", current.id).eq("assigned_to", user.id).neq("status", "cancelled");
      if (assignmentError) throw new Error(`Work order status could not be synchronized: ${assignmentError.message}`);
    }

    if (issue.afterPhoto?.startsWith("data:")) {
      const blob = dataUrlToBlob(issue.afterPhoto);
      const path = `${user.id}/${current.id}/${crypto.randomUUID()}-after.${extensionFor(blob.type)}`;
      const { error: uploadError } = await supabase.storage.from(ISSUE_MEDIA_BUCKET)
        .upload(path, blob, { contentType: blob.type, upsert: false });
      if (uploadError) throw uploadError;
      const { error: mediaError } = await supabase.from("issue_media").insert({
        issue_id: current.id, uploaded_by: user.id, storage_path: path,
        media_type: "image", media_stage: "after_repair",
      });
      if (mediaError) throw mediaError;
    }
    await refreshIssues();
  };

  const assignIssue: CityState["assignIssue"] = async (input) => {
    if (!supabase || !user) throw new Error("Please sign in before assigning an issue.");
    const { error } = await supabase.rpc("assign_citypulse_issue", {
      p_issue_id: input.issueId,
      p_department_id: input.departmentId,
      p_assigned_to: input.assignedTo,
      p_instructions: input.instructions?.trim() || null,
      p_due_at: input.dueAt || null,
    });
    if (error) throw error;
    await refreshIssues();
  };

  const slaAlertNotifications = useMemo(
    () => buildSlaAlertNotifications(issues, role, profile?.department_id, user?.id, acknowledgedSlaIds),
    [issues, role, profile?.department_id, user?.id, acknowledgedSlaIds]
  );

  const notifications = useMemo(
    () => [...slaAlertNotifications, ...dbNotifications],
    [slaAlertNotifications, dbNotifications]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.readAt).length,
    [notifications]
  );

  const markNotificationRead = useCallback(async (id: string) => {
    if (id.startsWith("sla-")) {
      setAcknowledgedSlaIds((prev) => new Set(prev).add(id));
      return;
    }
    const nowIso = new Date().toISOString();
    setDbNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? nowIso } : n)));
    if (!supabase || !user?.id) return;
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: nowIso })
      .eq("id", id)
      .eq("user_id", user.id);
    if (error) console.warn("Could not mark notification as read", error.message);
  }, [user?.id]);

  const markAllNotificationsRead = useCallback(async () => {
    const nowIso = new Date().toISOString();
    setAcknowledgedSlaIds((prev) => {
      const next = new Set(prev);
      slaAlertNotifications.forEach((a) => next.add(a.id));
      return next;
    });
    setDbNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? nowIso })));
    if (!supabase || !user?.id) return;
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: nowIso })
      .eq("user_id", user.id)
      .is("read_at", null);
    if (error) console.warn("Could not mark all notifications as read", error.message);
  }, [slaAlertNotifications, user?.id]);

  const value = useMemo<CityState>(() => ({
    issues, role, setRole, addIssue, updateIssue, assignIssue, search, setSearch,
    session, user, profile, profileError, authLoading, configured: isSupabaseConfigured,
    signIn, signUp, signOut, refreshIssues,
    notifications, unreadNotificationCount, markNotificationRead, markAllNotificationsRead,
  }), [
    issues, role, search, session, user, profile, profileError, authLoading, refreshIssues,
    notifications, unreadNotificationCount, markNotificationRead, markAllNotificationsRead,
  ]);

  return <CityContext.Provider value={value}>{children}</CityContext.Provider>;
}
export function useCity() {
  const value = useContext(CityContext);
  if (!value) throw new Error("CityProvider required");
  return value;
}
