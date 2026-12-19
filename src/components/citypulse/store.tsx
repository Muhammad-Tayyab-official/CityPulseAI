import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
import {
  buildSlaAlertNotifications,
  type CityNotification,
  type Issue,
  type Role,
  type Category,
  type Severity,
  type Status,
} from "@/lib/citypulse/model";

export type Profile = {
  id: string;
  full_name: string | null;
  phone?: string | null;
  neighbourhood?: string | null;
  notify_status_updates?: boolean;
  notify_sla_alerts?: boolean;
  role: string;
  department_id: string | null;
};

export type DepartmentRecord = {
  id: string;
  name: string;
  worker_head_id: string | null;
};

export type NotificationPreferences = {
  statusUpdates: boolean;
  slaAlerts: boolean;
};

type DbIssue = {
  id: string;
  reference_code: string;
  reported_by: string;
  category: string;
  title: string;
  description: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  severity: string;
  status: string;
  created_at: string;
  assigned_department_id: string | null;
  is_verified: boolean;
};

interface CityState {
  issues: Issue[];
  departments: DepartmentRecord[];
  isWorkerHead: boolean;
  workerHeadDepartmentIds: string[];
  role: Role;
  actualRole: Role;
  canSwitchRole: boolean;
  setRole: (role: Role) => void;
  addIssue: (issue: Issue) => Promise<Issue>;
  updateIssue: (issue: Issue) => Promise<void>;
  deleteIssue: (issue: Issue, reason?: string) => Promise<void>;
  assignIssue: (input: {
    issueId: string;
    departmentId: string;
    assignedTo?: string | null;
    instructions?: string;
    dueAt?: string;
  }) => Promise<void>;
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
  updateProfile: (input: {
    fullName: string;
    phone: string;
    neighbourhood: string;
  }) => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
  notificationPrefs: NotificationPreferences;
  updateNotificationPreferences: (prefs: NotificationPreferences) => Promise<void>;
  refreshIssues: () => Promise<void>;
  syncing: boolean;
  lastSyncedAt: string | null;
  notifications: CityNotification[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const CityContext = createContext<CityState | null>(null);

const SIGNED_URL_CACHE_TTL_MS = 45 * 60 * 1000;
const REALTIME_DEBOUNCE_MS = 350;
const FALLBACK_POLL_MS = 60000;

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
  pothole: "Road damage",
  road_damage: "Road damage",
  waste: "Waste accumulation",
  streetlight: "Streetlight failure",
  water_leakage: "Water & drainage",
  drainage: "Water & drainage",
  road_obstruction: "Road obstruction",
  other: "Infrastructure damage",
};
const statusToDb: Record<Status, string> = {
  Reported: "reported",
  "Under Review": "under_review",
  Verified: "verified",
  Assigned: "assigned",
  "In Progress": "in_progress",
  Resolved: "resolved",
  "Verified Complete": "verified_complete",
};
const statusFromDb: Record<string, Status> = {
  reported: "Reported",
  under_review: "Under Review",
  verified: "Verified",
  assigned: "Assigned",
  in_progress: "In Progress",
  resolved: "Resolved",
  verified_complete: "Verified Complete",
  rejected: "Reported",
};
const severityToDb: Record<Severity, string> = {
  Low: "low",
  Medium: "medium",
  High: "high",
};
const severityFromDb: Record<string, Severity> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "High",
  unassessed: "Medium",
};

function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, encoded] = dataUrl.split(",");
  const mime = meta?.match(/data:(.*?);base64/)?.[1] ?? "image/jpeg";
  const bytes = Uint8Array.from(atob(encoded ?? ""), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: mime });
}
function extensionFor(mime: string) {
  return mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
}

function readLocalMeta(userId: string): {
  phone?: string;
  neighbourhood?: string;
  statusUpdates?: boolean;
  slaAlerts?: boolean;
} {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(`citypulse-profile-prefs-${userId}`);
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function writeLocalMeta(
  userId: string,
  patch: {
    phone?: string;
    neighbourhood?: string;
    statusUpdates?: boolean;
    slaAlerts?: boolean;
  }
) {
  if (typeof window === "undefined") return;
  try {
    const current = readLocalMeta(userId);
    window.localStorage.setItem(
      `citypulse-profile-prefs-${userId}`,
      JSON.stringify({ ...current, ...patch })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function CityProvider({ children }: { children: ReactNode }) {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dbNotifications, setDbNotifications] = useState<CityNotification[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [acknowledgedSlaIds, setAcknowledgedSlaIds] = useState<Set<string>>(() => new Set());
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>({
    statusUpdates: true,
    slaAlerts: true,
  });

  // Performance caches & realtime coalescing refs
  const signedUrlCacheRef = useRef<Map<string, { url: string; expiresAt: number }>>(new Map());
  const staffNameCacheRef = useRef<Map<string, string>>(new Map());
  const refreshTimerRef = useRef<number | null>(null);
  const notifTimerRef = useRef<number | null>(null);
  const inFlightRefreshRef = useRef(false);
  const queuedRefreshRef = useRef(false);

  const actualRole: Role = roleFromDb[profile?.role ?? ""] ?? "Citizen";
  const canSwitchRole = actualRole === "City Administrator";
  const [viewRole, setViewRole] = useState<Role | null>(null);

  useEffect(() => {
    try {
      const v = window.sessionStorage.getItem("cp-view-role") as Role | null;
      if (v && (Object.values(roleFromDb) as string[]).includes(v)) setViewRole(v);
    } catch { /* storage unavailable */ }
  }, []);

  // An administrator can preview the UI as another role. Real DB authorization (RLS) remains profile.role.
  const role: Role = canSwitchRole && viewRole ? viewRole : actualRole;
  const setRole = useCallback(
    (next: Role) => {
      if (!canSwitchRole) {
        toast.info("Your access role is managed by the CityPulse administrator.");
        return;
      }
      setViewRole(next === actualRole ? null : next);
      try {
        if (next === actualRole) window.sessionStorage.removeItem("cp-view-role");
        else window.sessionStorage.setItem("cp-view-role", next);
      } catch { /* storage unavailable */ }
    },
    [canSwitchRole, actualRole]
  );

  const workerHeadDepartmentIds = useMemo(() => {
    if (!user?.id) return [];
    return departments.filter((d) => d.worker_head_id === user.id).map((d) => d.id);
  }, [departments, user?.id]);

  const isWorkerHead = profile?.role === "maintenance_worker" && workerHeadDepartmentIds.length > 0;

  const loadDepartments = useCallback(async () => {
    if (!supabase || !session) {
      setDepartments([]);
      return new Map<string, string>();
    }
    let rows: DepartmentRecord[] = [];
    const withHead = await supabase
      .from("departments")
      .select("id,name,worker_head_id")
      .eq("is_active", true)
      .order("name", { ascending: true });
    if (withHead.error) {
      // Fallback safely if v7 migration has not been applied yet
      const base = await supabase
        .from("departments")
        .select("id,name")
        .eq("is_active", true)
        .order("name", { ascending: true });
      if (!base.error && base.data) {
        rows = (base.data as { id: string; name: string }[]).map((d) => ({
          id: d.id,
          name: d.name,
          worker_head_id: null,
        }));
      }
    } else if (withHead.data) {
      rows = withHead.data as DepartmentRecord[];
    }
    setDepartments(rows);
    const map = new Map<string, string>();
    rows.forEach((d) => map.set(d.id, d.name));
    return map;
  }, [session]);

  const loadProfile = useCallback(async (currentUser: User | null) => {
    if (!supabase || !currentUser) {
      setProfile(null);
      setProfileError(null);
      return;
    }

    let data: Record<string, unknown> | null = null;
    let error: { message: string } | null = null;

    const fullQuery = await supabase
      .from("profiles")
      .select("id,full_name,phone,neighbourhood,notify_status_updates,notify_sla_alerts,role,department_id")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (fullQuery.error) {
      const baseQuery = await supabase
        .from("profiles")
        .select("id,full_name,phone,role,department_id")
        .eq("id", currentUser.id)
        .maybeSingle();
      data = baseQuery.data as Record<string, unknown> | null;
      error = baseQuery.error;
    } else {
      data = fullQuery.data as Record<string, unknown> | null;
    }

    if (error) {
      console.error("Profile load failed", error);
      setProfile(null);
      setProfileError(`Could not load your access profile: ${error.message}`);
      return;
    }

    const meta = (currentUser.user_metadata ?? {}) as Record<string, unknown>;
    const local = readLocalMeta(currentUser.id);

    if (!data) {
      const defaultName =
        (typeof meta.full_name === "string" && meta.full_name.trim()) ||
        (typeof meta.name === "string" && meta.name.trim()) ||
        null;
      const { data: inserted, error: insertErr } = await supabase
        .from("profiles")
        .insert({
          id: currentUser.id,
          full_name: defaultName,
          role: "citizen",
        })
        .select("id,full_name,phone,role,department_id")
        .maybeSingle();

      if (insertErr || !inserted) {
        setProfile({
          id: currentUser.id,
          full_name: defaultName,
          phone: typeof meta.phone === "string" ? meta.phone : local.phone ?? null,
          neighbourhood:
            typeof meta.neighbourhood === "string" ? meta.neighbourhood : local.neighbourhood ?? null,
          role: "citizen",
          department_id: null,
        });
        setProfileError(null);
        return;
      }
      data = inserted as Record<string, unknown>;
    }

    const resolvedPhone =
      (typeof data.phone === "string" && data.phone) ||
      (typeof meta.phone === "string" ? meta.phone : undefined) ||
      local.phone ||
      null;
    const resolvedNeighbourhood =
      (typeof data.neighbourhood === "string" && data.neighbourhood) ||
      (typeof meta.neighbourhood === "string" ? meta.neighbourhood : undefined) ||
      local.neighbourhood ||
      null;
    const resolvedStatusUpdates =
      typeof data.notify_status_updates === "boolean"
        ? data.notify_status_updates
        : typeof meta.notify_status_updates === "boolean"
        ? meta.notify_status_updates
        : local.statusUpdates ?? true;
    const resolvedSlaAlerts =
      typeof data.notify_sla_alerts === "boolean"
        ? data.notify_sla_alerts
        : typeof meta.notify_sla_alerts === "boolean"
        ? meta.notify_sla_alerts
        : local.slaAlerts ?? true;

    setProfile({
      id: String(data.id),
      full_name: typeof data.full_name === "string" ? data.full_name : null,
      phone: resolvedPhone,
      neighbourhood: resolvedNeighbourhood,
      notify_status_updates: resolvedStatusUpdates,
      notify_sla_alerts: resolvedSlaAlerts,
      role: typeof data.role === "string" ? data.role : "citizen",
      department_id: typeof data.department_id === "string" ? data.department_id : null,
    });
    setNotificationPrefs({
      statusUpdates: resolvedStatusUpdates,
      slaAlerts: resolvedSlaAlerts,
    });
    setProfileError(null);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!supabase || !session?.user?.id) {
      setDbNotifications([]);
      return;
    }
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
    if (!supabase || !session) {
      setIssues([]);
      setLastSyncedAt(null);
      return;
    }
    if (inFlightRefreshRef.current) {
      queuedRefreshRef.current = true;
      return;
    }
    inFlightRefreshRef.current = true;
    setSyncing(true);
    try {
      const [issuesRes, departmentNames] = await Promise.all([
        supabase
          .from("issues")
          .select(
            "id,reference_code,reported_by,category,title,description,address,latitude,longitude,severity,status,created_at,assigned_department_id,is_verified"
          )
          .order("created_at", { ascending: false })
          .limit(500),
        loadDepartments(),
      ]);

      if (issuesRes.error) {
        toast.error(`Could not load reports: ${issuesRes.error.message}`);
        return;
      }
      const rows = (issuesRes.data ?? []) as DbIssue[];
      const ids = rows.map((row) => row.id);
      const isStaff = Boolean(profile?.role && profile.role !== "citizen");

      const assigneeByIssue = new Map<string, string>();
      const latestAssignmentByIssue = new Map<
        string,
        { id: string; department_id: string | null; assigned_to: string | null; status: string; due_at: string | null }
      >();

      const mediaPromise = ids.length
        ? supabase
            .from("issue_media")
            .select("issue_id,storage_path,media_stage")
            .in("issue_id", ids)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] as { issue_id: string; storage_path: string; media_stage: string }[] });

      const assignmentsPromise = isStaff && ids.length
        ? supabase
            .from("assignments")
            .select("id,issue_id,department_id,assigned_to,status,due_at,created_at")
            .in("issue_id", ids)
            .neq("status", "cancelled")
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: null });

      // Skip restricted tables for citizen sessions (eliminates 2 unnecessary round-trips per refresh)
      const maintenanceNotesPromise = isStaff && ids.length
        ? supabase
            .from("maintenance_updates")
            .select("issue_id,note,created_at")
            .in("issue_id", ids)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: null });

      const inspectionNotesPromise = isStaff && ids.length
        ? supabase
            .from("inspections")
            .select("issue_id,findings,inspected_at")
            .in("issue_id", ids)
            .order("inspected_at", { ascending: true })
        : Promise.resolve({ data: null });

      const [mediaRes, assignmentsRes, maintenanceNotes, inspectionNotes] = await Promise.all([
        mediaPromise,
        assignmentsPromise,
        maintenanceNotesPromise,
        inspectionNotesPromise,
      ]);

      if (assignmentsRes.data) {
        assignmentsRes.data.forEach((assignment) => {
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
        const missingIds = assigneeIds.filter((id) => !staffNameCacheRef.current.has(id));
        if (missingIds.length) {
          const { data: staffProfiles } = await supabase
            .from("profiles")
            .select("id,full_name")
            .in("id", missingIds);
          staffProfiles?.forEach((staff) => {
            staffNameCacheRef.current.set(
              staff.id,
              staff.full_name?.trim() || `Staff · ${staff.id.slice(0, 8)}`
            );
          });
        }
        latestAssignmentByIssue.forEach((assignment, issueId) => {
          if (!assignment.assigned_to) return;
          const name = staffNameCacheRef.current.get(assignment.assigned_to);
          if (name) assigneeByIssue.set(issueId, name);
        });
      }

      const media = (mediaRes.data ?? []) as { issue_id: string; storage_path: string; media_stage: string }[];
      const signedByPath = new Map<string, string>();
      if (media.length) {
        const now = Date.now();
        const pathsToSign: string[] = [];
        const uniquePaths = [...new Set(media.map((item) => item.storage_path))];
        uniquePaths.forEach((path) => {
          const cached = signedUrlCacheRef.current.get(path);
          if (cached && cached.expiresAt > now) {
            signedByPath.set(path, cached.url);
          } else {
            pathsToSign.push(path);
          }
        });
        if (pathsToSign.length) {
          const { data: signed } = await supabase.storage
            .from(ISSUE_MEDIA_BUCKET)
            .createSignedUrls(pathsToSign, 3600);
          signed?.forEach((item, index) => {
            const path = pathsToSign[index]!;
            if (item.signedUrl) {
              signedByPath.set(path, item.signedUrl);
              signedUrlCacheRef.current.set(path, {
                url: item.signedUrl,
                expiresAt: now + SIGNED_URL_CACHE_TTL_MS,
              });
            }
          });
        }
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
      maintenanceNotes.data?.forEach((row) => {
        if (!row.note) return;
        notesByIssue.set(row.issue_id, [...(notesByIssue.get(row.issue_id) ?? []), row.note]);
      });
      inspectionNotes.data?.forEach((row) => {
        if (!row.findings) return;
        notesByIssue.set(row.issue_id, [...(notesByIssue.get(row.issue_id) ?? []), row.findings]);
      });

      setIssues(
        rows.map((row) => {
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
            department: row.assigned_department_id ? departmentNames.get(row.assigned_department_id) ?? "" : "",
            assignee: assigneeByIssue.get(row.id) ?? "",
            notes: notesByIssue.get(row.id) ?? [],
            ...((row.assigned_department_id ?? latestAssignment?.department_id)
              ? { departmentId: (row.assigned_department_id ?? latestAssignment?.department_id)! }
              : {}),
            ...(latestAssignment
              ? {
                  assignmentId: latestAssignment.id,
                  assignmentStatus: latestAssignment.status,
                  ...(latestAssignment.assigned_to ? { assignedToId: latestAssignment.assigned_to } : {}),
                  dueAt: latestAssignment.due_at,
                }
              : {}),
            ...(mediaByIssue.get(row.id) ? { photo: mediaByIssue.get(row.id) } : {}),
            ...(afterMediaByIssue.get(row.id) ? { afterPhoto: afterMediaByIssue.get(row.id) } : {}),
          };
        })
      );
      setLastSyncedAt(new Date().toISOString());
    } finally {
      inFlightRefreshRef.current = false;
      setSyncing(false);
      if (queuedRefreshRef.current) {
        queuedRefreshRef.current = false;
        void refreshIssues();
      }
    }
  }, [session, profile?.role, loadDepartments]);

  const scheduleRefreshIssues = useCallback(() => {
    if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = null;
      void refreshIssues();
    }, REALTIME_DEBOUNCE_MS);
  }, [refreshIssues]);

  const scheduleRefreshNotifications = useCallback(() => {
    if (notifTimerRef.current !== null) window.clearTimeout(notifTimerRef.current);
    notifTimerRef.current = window.setTimeout(() => {
      notifTimerRef.current = null;
      void refreshNotifications();
    }, REALTIME_DEBOUNCE_MS);
  }, [refreshNotifications]);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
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
      if (!nextSession) {
        setProfile(null);
        setProfileError(null);
        setIssues([]);
        setDepartments([]);
        signedUrlCacheRef.current.clear();
        staffNameCacheRef.current.clear();
      } else {
        setAuthLoading(true);
        setTimeout(() => {
          void loadProfile(nextSession.user).finally(() => setAuthLoading(false));
        }, 0);
      }
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  useEffect(() => {
    if (!session || !supabase) {
      setIssues([]);
      setDbNotifications([]);
      return;
    }
    void refreshIssues();
    void refreshNotifications();
    const channel = supabase
      .channel(`citypulse-live-issues-${session.user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "issues" }, () => {
        scheduleRefreshIssues();
        scheduleRefreshNotifications();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "issue_media" }, () => {
        scheduleRefreshIssues();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "assignments" }, () => {
        scheduleRefreshIssues();
        scheduleRefreshNotifications();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "departments" }, () => {
        scheduleRefreshIssues();
      })
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${session.user.id}` },
        () => {
          scheduleRefreshNotifications();
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          scheduleRefreshIssues();
          scheduleRefreshNotifications();
        }
      });

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        scheduleRefreshIssues();
        scheduleRefreshNotifications();
      }
    };
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshIssues();
        void refreshNotifications();
      }
    }, FALLBACK_POLL_MS);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(intervalId);
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
      if (notifTimerRef.current !== null) window.clearTimeout(notifTimerRef.current);
      document.removeEventListener("visibilitychange", onVisibility);
      void supabase?.removeChannel(channel);
    };
  }, [session?.user.id, refreshIssues, refreshNotifications, scheduleRefreshIssues, scheduleRefreshNotifications]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      throw new Error(
        "Supabase is not configured. Add the VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY environment variables."
      );
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) throw error;
    if (data.user) await loadProfile(data.user);
  }, [loadProfile]);

  const signUp = useCallback(async (email: string, password: string, fullName: string) => {
    if (!supabase) throw new Error("Supabase is not configured.");
    const cleanName = fullName.trim();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: { full_name: cleanName, role: "citizen" } },
    });
    if (error) throw error;
    if (data.user && (data.user.identities?.length ?? 0) === 0) {
      throw new Error("An account with this email already exists. Please sign in instead.");
    }
    if (data.user && data.session) {
      await loadProfile(data.user);
    }
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setViewRole(null);
    signedUrlCacheRef.current.clear();
    staffNameCacheRef.current.clear();
    try { window.sessionStorage.removeItem("cp-view-role"); } catch { /* storage unavailable */ }
  }, []);

  const updateProfile: CityState["updateProfile"] = useCallback(
    async ({ fullName, phone, neighbourhood }) => {
      if (!supabase || !user) throw new Error("Please sign in to update your profile.");
      const cleanName = fullName.trim();
      const cleanPhone = phone.trim();
      const cleanNeighbourhood = neighbourhood.trim();

      const fullUpdate = await supabase
        .from("profiles")
        .update({
          full_name: cleanName || null,
          phone: cleanPhone || null,
          neighbourhood: cleanNeighbourhood || null,
        })
        .eq("id", user.id);

      if (fullUpdate.error) {
        const baseUpdate = await supabase
          .from("profiles")
          .update({
            full_name: cleanName || null,
            phone: cleanPhone || null,
          })
          .eq("id", user.id);
        if (baseUpdate.error) {
          console.warn("Profiles table update fallback:", baseUpdate.error.message);
        }
      }

      const { data: authUpdated, error: authError } = await supabase.auth.updateUser({
        data: {
          full_name: cleanName || null,
          phone: cleanPhone || null,
          neighbourhood: cleanNeighbourhood || null,
        },
      });
      if (authError) throw authError;

      writeLocalMeta(user.id, {
        phone: cleanPhone,
        neighbourhood: cleanNeighbourhood,
      });

      staffNameCacheRef.current.set(user.id, cleanName || `Staff · ${user.id.slice(0, 8)}`);
      if (authUpdated.user) setUser(authUpdated.user);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              full_name: cleanName || null,
              phone: cleanPhone || null,
              neighbourhood: cleanNeighbourhood || null,
            }
          : prev
      );
    },
    [user]
  );

  const changePassword: CityState["changePassword"] = useCallback(
    async (newPassword) => {
      if (!supabase || !user) throw new Error("Please sign in to change your password.");
      if (newPassword.length < 8) {
        throw new Error("New password must be at least 8 characters long.");
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
    },
    [user]
  );

  const updateNotificationPreferences: CityState["updateNotificationPreferences"] = useCallback(
    async (prefs) => {
      setNotificationPrefs(prefs);
      if (!supabase || !user) return;

      writeLocalMeta(user.id, {
        statusUpdates: prefs.statusUpdates,
        slaAlerts: prefs.slaAlerts,
      });

      await supabase
        .from("profiles")
        .update({
          notify_status_updates: prefs.statusUpdates,
          notify_sla_alerts: prefs.slaAlerts,
        })
        .eq("id", user.id);

      await supabase.auth.updateUser({
        data: {
          notify_status_updates: prefs.statusUpdates,
          notify_sla_alerts: prefs.slaAlerts,
        },
      });
    },
    [user]
  );

  const addIssue = useCallback(
    async (issue: Issue): Promise<Issue> => {
      if (!supabase || !user) throw new Error("Please sign in before submitting a report.");
      let storagePath: string | null = null;
      if (issue.photo) {
        const blob = dataUrlToBlob(issue.photo);
        storagePath = `${user.id}/${crypto.randomUUID()}.${extensionFor(blob.type)}`;
        const upload = await supabase.storage.from(ISSUE_MEDIA_BUCKET).upload(storagePath, blob, {
          contentType: blob.type,
          upsert: false,
        });
        if (upload.error) {
          throw new Error(
            `Photo upload failed (${upload.error.code ?? "storage"}): ${upload.error.message}${
              upload.error.hint ? ` · ${upload.error.hint}` : ""
            }`
          );
        }
      }
      const { data, error } = await supabase
        .from("issues")
        .insert({
          reported_by: user.id,
          category: categoryToDb[issue.category],
          title: issue.title,
          description: issue.description,
          address: issue.location,
          latitude: issue.lat,
          longitude: issue.lng,
          severity: severityToDb[issue.severity],
          status: "reported",
        })
        .select("id,reference_code")
        .single();
      if (error) {
        if (storagePath) await supabase.storage.from(ISSUE_MEDIA_BUCKET).remove([storagePath]);
        throw new Error(
          `Report database insert failed (${error.code ?? "database"}): ${error.message}${
            error.details ? ` · ${error.details}` : ""
          }${error.hint ? ` · ${error.hint}` : ""}`
        );
      }
      if (storagePath) {
        const mediaInsert = await supabase.from("issue_media").insert({
          issue_id: data.id,
          uploaded_by: user.id,
          storage_path: storagePath,
          media_type: "image",
          media_stage: "report",
        });
        if (mediaInsert.error) {
          throw new Error(
            `Report was created as ${data.reference_code}, but photo metadata could not be saved (${
              mediaInsert.error.code ?? "database"
            }): ${mediaInsert.error.message}`
          );
        }
      }
      await refreshIssues();
      return { ...issue, dbId: data.id, id: data.reference_code };
    },
    [user, refreshIssues]
  );

  const updateIssue = useCallback(
    async (issue: Issue) => {
      if (!supabase || !user) throw new Error("Please sign in.");
      const existing = issues.find((item) => item.id === issue.id);
      let currentId = issue.dbId ?? existing?.dbId;
      let currentStatusDb = existing ? statusToDb[existing.status] : undefined;

      if (!currentId || !currentStatusDb) {
        const { data: current, error: findError } = await supabase
          .from("issues")
          .select("id,status")
          .eq("reference_code", issue.id)
          .single();
        if (findError) throw findError;
        currentId = current.id;
        currentStatusDb = current.status;
      }

      const previousNotes = existing?.notes ?? [];
      const newNote = issue.notes.length > previousNotes.length ? issue.notes.at(-1) : undefined;
      const statusChanged = statusToDb[issue.status] !== currentStatusDb;
      const isNewVerification = issue.status === "Verified" && currentStatusDb !== "verified";

      // 1. Upload completion photograph BEFORE advancing status to Resolved (required by DB trigger).
      if (issue.afterPhoto?.startsWith("data:")) {
        const blob = dataUrlToBlob(issue.afterPhoto);
        const path = `${user.id}/${currentId}/${crypto.randomUUID()}-after.${extensionFor(blob.type)}`;
        const { error: uploadError } = await supabase.storage
          .from(ISSUE_MEDIA_BUCKET)
          .upload(path, blob, { contentType: blob.type, upsert: false });
        if (uploadError) throw uploadError;
        const { error: mediaError } = await supabase.from("issue_media").insert({
          issue_id: currentId,
          uploaded_by: user.id,
          storage_path: path,
          media_type: "image",
          media_stage: "after_repair",
        });
        if (mediaError) throw mediaError;
      }

      // 2. Insert inspection or maintenance note BEFORE advancing status so DB trigger validates proof.
      if (!isNewVerification) {
        if (
          profile?.role === "field_inspector" &&
          (Boolean(newNote) || (statusChanged && issue.status === "Under Review"))
        ) {
          const { error: inspectionError } = await supabase.from("inspections").insert({
            issue_id: currentId,
            inspector_id: user.id,
            findings: newNote ?? null,
            is_genuine: true,
          });
          if (inspectionError) throw new Error(`Inspection record could not be saved: ${inspectionError.message}`);
        } else if (
          ["maintenance_worker", "department_admin", "city_admin"].includes(profile?.role ?? "") &&
          (Boolean(newNote) || statusChanged)
        ) {
          const { error: noteError } = await supabase.from("maintenance_updates").insert({
            issue_id: currentId,
            updated_by: user.id,
            status: statusToDb[issue.status],
            note: newNote ?? null,
          });
          if (noteError) throw new Error(`Work update could not be saved: ${noteError.message}`);
        }
      }

      // 3. Apply status / verification transition.
      if (isNewVerification) {
        const { error: verifyError } = await supabase.rpc("verify_citypulse_issue", {
          p_issue_id: currentId,
          p_findings: newNote ?? null,
        });
        if (verifyError) {
          throw new Error(
            `Verification failed: ${verifyError.message}${verifyError.details ? ` · ${verifyError.details}` : ""}`
          );
        }
      }

      const update: Record<string, unknown> = {
        severity: severityToDb[issue.severity],
        category: categoryToDb[issue.category],
        address: issue.location,
        latitude: Number.isFinite(issue.lat) ? issue.lat : null,
        longitude: Number.isFinite(issue.lng) ? issue.lng : null,
      };
      if (!isNewVerification) update.status = statusToDb[issue.status];
      const { error } = await supabase.from("issues").update(update).eq("id", currentId);
      if (error) throw error;

      // 4. Synchronize legacy Field Crew assignment records when an existing worker updates a work order.
      if (profile?.role === "maintenance_worker" && ["In Progress", "Resolved"].includes(issue.status)) {
        const assignmentStatus = issue.status === "Resolved" ? "completed" : "in_progress";
        const baseUpdate = supabase
          .from("assignments")
          .update({ status: assignmentStatus })
          .eq("issue_id", currentId)
          .neq("status", "cancelled");
        const scopedUpdate =
          existing?.departmentId && workerHeadDepartmentIds.includes(existing.departmentId)
            ? baseUpdate
            : baseUpdate.eq("assigned_to", user.id);
        const { error: assignmentError } = await scopedUpdate;
        if (assignmentError) {
          throw new Error(`Work order status could not be synchronized: ${assignmentError.message}`);
        }
      }

      await refreshIssues();
    },
    [issues, user, profile?.role, workerHeadDepartmentIds, refreshIssues]
  );

  const deleteIssue = useCallback(
    async (issue: Issue, reason?: string) => {
      if (!supabase || !user) throw new Error("Please sign in.");
      if (profile?.role !== "city_admin") {
        throw new Error("Only a City Administrator can permanently delete a report.");
      }
      if (!issue.dbId) {
        throw new Error("Missing database record ID for this report.");
      }
      const { data, error } = await supabase.rpc("delete_citypulse_issue", {
        p_issue_id: issue.dbId,
        p_reason: reason?.trim() || null,
      });
      if (error) throw new Error(error.message);

      const storagePaths = Array.isArray((data as { storage_paths?: unknown })?.storage_paths)
        ? ((data as { storage_paths: string[] }).storage_paths ?? [])
        : [];
      if (storagePaths.length) {
        const { error: removeError } = await supabase.storage
          .from(ISSUE_MEDIA_BUCKET)
          .remove(storagePaths);
        storagePaths.forEach((path) => signedUrlCacheRef.current.delete(path));
        if (removeError) {
          toast.warning(`Report deleted, but some stored photos could not be purged: ${removeError.message}`);
        }
      }
      setIssues((prev) => prev.filter((item) => item.id !== issue.id));
      await refreshIssues();
    },
    [user, profile?.role, refreshIssues]
  );

  const assignIssue: CityState["assignIssue"] = useCallback(
    async (input) => {
      if (!supabase || !user) throw new Error("Please sign in before assigning an issue.");
      const { error } = await supabase.rpc("assign_citypulse_issue", {
        p_issue_id: input.issueId,
        p_department_id: input.departmentId,
        p_assigned_to: input.assignedTo || null,
        p_instructions: input.instructions?.trim() || null,
        p_due_at: input.dueAt || null,
      });
      if (error) throw error;
      await refreshIssues();
    },
    [user, refreshIssues]
  );

  const slaAlertNotifications = useMemo(
    () =>
      notificationPrefs.slaAlerts
        ? buildSlaAlertNotifications(issues, role, profile?.department_id, user?.id, acknowledgedSlaIds)
        : [],
    [issues, role, profile?.department_id, user?.id, acknowledgedSlaIds, notificationPrefs.slaAlerts]
  );

  const notifications = useMemo(
    () => [
      ...slaAlertNotifications,
      ...(notificationPrefs.statusUpdates ? dbNotifications : []),
    ],
    [slaAlertNotifications, dbNotifications, notificationPrefs.statusUpdates]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !n.readAt).length,
    [notifications]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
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
    },
    [user?.id]
  );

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

  const value = useMemo<CityState>(
    () => ({
      issues,
      departments,
      isWorkerHead,
      workerHeadDepartmentIds,
      role,
      actualRole,
      canSwitchRole,
      setRole,
      addIssue,
      updateIssue,
      deleteIssue,
      assignIssue,
      search,
      setSearch,
      session,
      user,
      profile,
      profileError,
      authLoading,
      configured: isSupabaseConfigured,
      signIn,
      signUp,
      signOut,
      updateProfile,
      changePassword,
      notificationPrefs,
      updateNotificationPreferences,
      refreshIssues,
      syncing,
      lastSyncedAt,
      notifications,
      unreadNotificationCount,
      markNotificationRead,
      markAllNotificationsRead,
    }),
    [
      issues,
      departments,
      isWorkerHead,
      workerHeadDepartmentIds,
      role,
      actualRole,
      canSwitchRole,
      setRole,
      addIssue,
      updateIssue,
      deleteIssue,
      assignIssue,
      search,
      session,
      user,
      profile,
      profileError,
      authLoading,
      signIn,
      signUp,
      signOut,
      updateProfile,
      changePassword,
      notificationPrefs,
      updateNotificationPreferences,
      refreshIssues,
      syncing,
      lastSyncedAt,
      notifications,
      unreadNotificationCount,
      markNotificationRead,
      markAllNotificationsRead,
    ]
  );

  return <CityContext.Provider value={value}>{children}</CityContext.Provider>;
}

export function useCity() {
  const value = useContext(CityContext);
  if (!value) throw new Error("CityProvider required");
  return value;
}
