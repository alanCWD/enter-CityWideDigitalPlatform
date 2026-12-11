import { useEffect, useState, useCallback, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  Loader2,
  Users,
  Trash2,
  Shield,
  Briefcase,
  User as UserIcon,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase, SUPABASE_URL } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole, type AppRole } from "@/hooks/useUserRole";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { TopBar } from "@/components/dashboard/TopBar";

interface ManagedUser {
  id: string;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  roles: AppRole[];
}

type HandoffRole = "agency_staff" | "super_admin";

interface HandoffEntry {
  email: string;
  role: HandoffRole;
  active: boolean;
  created_at: string;
}

const ROLE_META: Record<AppRole, { icon: typeof Shield; color: string; label: string }> = {
  super_admin: { icon: Shield, color: "text-[#F59E0B] bg-[#F59E0B]/15 border-[#F59E0B]/30", label: "Super admin" },
  admin: { icon: Shield, color: "text-[#22C55E] bg-[#22C55E]/15 border-[#22C55E]/30", label: "Admin" },
  agency: { icon: Briefcase, color: "text-[#0078D7] bg-[#0078D7]/15 border-[#0078D7]/30", label: "Agency" },
  client: { icon: UserIcon, color: "text-[#A855F7] bg-[#A855F7]/15 border-[#A855F7]/30", label: "Client" },
};

const formatDate = (d: string | null) =>
  d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

function ToastBanner({ msg, type, onClose }: { msg: string; type: "success" | "error"; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div
      className={cn(
        "fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl text-sm font-bold border",
        type === "success"
          ? "bg-[#111E33] border-[#22C55E]/30 text-[#22C55E]"
          : "bg-[#111E33] border-red-400/30 text-red-400",
      )}
    >
      {type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
      {msg}
    </div>
  );
}

export function AdminUsers() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { isAdmin, loading: roleLoading, reload: reloadRoles } = useUserRole(user?.id);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const [bootstrapAttempted, setBootstrapAttempted] = useState(false);
  const [handoff, setHandoff] = useState<HandoffEntry[]>([]);
  const [handoffLoading, setHandoffLoading] = useState(true);
  const [handoffEmail, setHandoffEmail] = useState("");
  const [handoffRole, setHandoffRole] = useState<HandoffRole>("agency_staff");
  const [handoffBusy, setHandoffBusy] = useState<string | null>(null);

  const callApi = useCallback(
    async (body: Record<string, unknown>) => {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      const res = await fetch(`${SUPABASE_URL}/functions/v1/admin-users`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token ?? ""}`,
        },
        body: JSON.stringify(body),
      });
      return res.json();
    },
    [],
  );

  const loadUsers = useCallback(async () => {
    setLoading(true);
    const data = await callApi({ action: "list" });
    if (data.error) {
      setToast({ msg: data.error, type: "error" });
      setUsers([]);
    } else {
      setUsers(data.users ?? []);
    }
    setLoading(false);
  }, [callApi]);

  const loadHandoff = useCallback(async () => {
    setHandoffLoading(true);
    const data = await callApi({ action: "handoffList" });
    if (data.error) {
      setToast({ msg: data.error, type: "error" });
      setHandoff([]);
    } else {
      setHandoff((data.entries ?? []) as HandoffEntry[]);
    }
    setHandoffLoading(false);
  }, [callApi]);

  // Redirect if not signed in
  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/portal/login", { replace: true, state: { from: "/admin/users" } });
    }
  }, [authLoading, user, navigate]);

  // Bootstrap admin if none exists, then load
  useEffect(() => {
    if (authLoading || roleLoading || !user) return;
    if (isAdmin) {
      loadUsers();
      void loadHandoff();
      return;
    }
    if (bootstrapAttempted) return;
    setBootstrapAttempted(true);
    (async () => {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      const res = await fetch(`${SUPABASE_URL}/functions/v1/bootstrap-admin`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token ?? ""}` },
      });
      const data = await res.json();
      if (data.bootstrapped) {
        setToast({ msg: "You are now the system admin", type: "success" });
        await reloadRoles();
      }
    })();
  }, [authLoading, roleLoading, user, isAdmin, bootstrapAttempted, reloadRoles, loadUsers, loadHandoff]);

  const toggleRole = async (userId: string, role: AppRole, currentlyHas: boolean) => {
    setBusyUserId(userId);
    const data = await callApi({ action: "setRole", userId, role, enabled: !currentlyHas });
    if (data.error) {
      setToast({ msg: data.error, type: "error" });
    } else {
      setToast({ msg: `${currentlyHas ? "Removed" : "Granted"} ${role} role`, type: "success" });
      await loadUsers();
      if (userId === user?.id) await reloadRoles();
    }
    setBusyUserId(null);
  };

  const deleteUser = async (u: ManagedUser) => {
    if (!window.confirm(`Permanently delete ${u.email}? This cannot be undone.`)) return;
    setBusyUserId(u.id);
    const data = await callApi({ action: "deleteUser", userId: u.id });
    if (data.error) {
      setToast({ msg: data.error, type: "error" });
    } else {
      setToast({ msg: "User deleted", type: "success" });
      await loadUsers();
    }
    setBusyUserId(null);
  };

  const addHandoff = async (event: FormEvent) => {
    event.preventDefault();
    const email = handoffEmail.trim().toLowerCase();
    if (!email) return;
    setHandoffBusy(email);
    const data = await callApi({ action: "handoffAdd", email, role: handoffRole });
    if (data.error) {
      setToast({ msg: data.error, type: "error" });
    } else {
      setHandoffEmail("");
      setToast({
        msg: data.clientAccount
          ? "Handoff enabled. Note: this account also has client access."
          : "Dashboard handoff enabled",
        type: "success",
      });
      await loadHandoff();
    }
    setHandoffBusy(null);
  };

  const setHandoffActive = async (email: string, active: boolean) => {
    setHandoffBusy(email);
    const data = await callApi({ action: "handoffSetActive", email, active });
    if (data.error) {
      setToast({ msg: data.error, type: "error" });
    } else {
      setToast({ msg: active ? "Handoff access restored" : "Handoff access revoked", type: "success" });
      await loadHandoff();
    }
    setHandoffBusy(null);
  };

  if (authLoading || roleLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-6 h-6 text-[#0078D7] animate-spin" />
        </div>
      </DashboardLayout>
    );
  }

  if (!user) return null;

  if (!isAdmin) {
    return (
      <DashboardLayout>
        <div className="p-6">
          <div className="max-w-md mx-auto bg-[#111E33] rounded-2xl border border-white/8 p-8 text-center">
            <Shield className="w-8 h-8 text-yellow-400 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-[#EEF1FA] mb-2">Admins only</h2>
            <p className="text-xs text-[rgba(238,241,250,0.6)] leading-relaxed">
              Your account doesn't have admin privileges. Ask an existing admin to grant you the
              <span className="font-bold text-[#22C55E]"> admin </span>
              role for <span className="text-[#0078D7] font-semibold">{user.email}</span>.
            </p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <TopBar
        title="User Management"
        subtitle={`${users.length} user${users.length !== 1 ? "s" : ""} · grant or revoke roles`}
        action={{ label: "Refresh", onClick: loadUsers }}
      />
      <div className="p-6 space-y-4">
        {loading ? (
          <div className="flex items-center justify-center py-16 gap-3 text-[rgba(238,241,250,0.4)]">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Loading users...</span>
          </div>
        ) : users.length === 0 ? (
          <div className="bg-[#111E33] rounded-2xl border border-white/8 p-12 flex flex-col items-center text-center">
            <Users className="w-8 h-8 text-[#0078D7] mb-3" />
            <h3 className="text-base font-bold text-[#EEF1FA] mb-1">No users found</h3>
            <button
              onClick={loadUsers}
              className="mt-3 flex items-center gap-1.5 text-xs text-[#0078D7] hover:underline"
            >
              <RefreshCw className="w-3 h-3" /> Try again
            </button>
          </div>
        ) : (
          <div className="bg-[#111E33] rounded-2xl border border-white/8 overflow-hidden">
            <table className="w-full">
              <thead className="bg-white/3 border-b border-white/8">
                <tr>
                  <th className="text-left text-[10px] font-bold text-[rgba(238,241,250,0.5)] uppercase tracking-wider px-4 py-3">
                    User
                  </th>
                  <th className="text-left text-[10px] font-bold text-[rgba(238,241,250,0.5)] uppercase tracking-wider px-4 py-3 hidden md:table-cell">
                    Created
                  </th>
                  <th className="text-left text-[10px] font-bold text-[rgba(238,241,250,0.5)] uppercase tracking-wider px-4 py-3 hidden md:table-cell">
                    Last sign-in
                  </th>
                  <th className="text-left text-[10px] font-bold text-[rgba(238,241,250,0.5)] uppercase tracking-wider px-4 py-3">
                    Roles
                  </th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isMe = u.id === user.id;
                  const busy = busyUserId === u.id;
                  return (
                    <tr key={u.id} className="border-b border-white/5 last:border-b-0 hover:bg-white/2">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-[linear-gradient(135deg,#0078D7,#00447A)] flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                            {(u.email || "?").charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#EEF1FA] truncate flex items-center gap-1.5">
                              {u.email}
                              {isMe && (
                                <span className="text-[9px] font-bold bg-[#0078D7]/15 text-[#0078D7] px-1.5 py-0.5 rounded-full">
                                  you
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[rgba(238,241,250,0.55)] hidden md:table-cell">
                        {formatDate(u.created_at)}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[rgba(238,241,250,0.55)] hidden md:table-cell">
                        {formatDate(u.last_sign_in_at)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {(["super_admin", "admin", "agency", "client"] as AppRole[]).map((role) => {
                            const has = u.roles.includes(role);
                            const meta = ROLE_META[role];
                            return (
                              <button
                                key={role}
                                disabled={busy}
                                onClick={() => toggleRole(u.id, role, has)}
                                className={cn(
                                  "flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full border transition-all",
                                  has
                                    ? meta.color
                                    : "text-[rgba(238,241,250,0.35)] border-white/10 bg-white/3 hover:bg-white/5 hover:text-[rgba(238,241,250,0.6)]",
                                  busy && "opacity-50 cursor-not-allowed",
                                )}
                                title={has ? `Click to remove ${meta.label} role` : `Click to grant ${meta.label} role`}
                              >
                                <meta.icon className="w-2.5 h-2.5" />
                                {meta.label}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          disabled={busy || isMe}
                          onClick={() => deleteUser(u)}
                          className={cn(
                            "p-1.5 rounded-lg border transition-colors",
                            isMe
                              ? "bg-white/3 border-white/8 text-[rgba(238,241,250,0.2)] cursor-not-allowed"
                              : "bg-white/5 border-white/10 text-[rgba(238,241,250,0.4)] hover:text-red-400 hover:border-red-400/30",
                          )}
                          title={isMe ? "You can't delete yourself" : "Delete user"}
                        >
                          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="bg-[#111E33] rounded-2xl border border-white/8 p-5">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#0078D7]/15 border border-[#0078D7]/30 flex items-center justify-center flex-shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#49A7FF]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#EEF1FA]">Dashboard handoff</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-[rgba(238,241,250,0.55)]">
                Emails allowed to sign in from the CityWide dashboard. A first handoff creates
                the staff account if it does not exist yet; no password is created.
              </p>
            </div>
          </div>

          <form onSubmit={addHandoff} className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_170px_auto]">
            <label className="sr-only" htmlFor="handoff-email">Staff email</label>
            <input
              id="handoff-email"
              type="email"
              required
              value={handoffEmail}
              onChange={(event) => setHandoffEmail(event.target.value)}
              placeholder="staff@citywidedigital.ca"
              className="w-full bg-[#0A1120] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#EEF1FA] placeholder:text-[rgba(238,241,250,0.3)] focus:outline-none focus:border-[#0078D7]"
            />
            <label className="sr-only" htmlFor="handoff-role">Role granted on first handoff</label>
            <select
              id="handoff-role"
              value={handoffRole}
              onChange={(event) => setHandoffRole(event.target.value as HandoffRole)}
              className="w-full bg-[#0A1120] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#EEF1FA] focus:outline-none focus:border-[#0078D7]"
            >
              <option value="agency_staff">Agency staff</option>
              <option value="super_admin">Super admin</option>
            </select>
            <button
              type="submit"
              disabled={handoffBusy !== null || !handoffEmail.trim()}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg bg-[#0078D7] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0068BD]",
                (handoffBusy !== null || !handoffEmail.trim()) && "opacity-50 cursor-not-allowed",
              )}
            >
              {handoffBusy === handoffEmail.trim().toLowerCase() ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              Allow
            </button>
          </form>
          <p className="mt-2 text-[10px] leading-relaxed text-[rgba(238,241,250,0.4)]">
            Adding an email that already belongs to a client account gives that person agency
            access on their next handoff.
          </p>

          {handoffLoading ? (
            <div className="mt-4 flex items-center gap-2 text-[11px] text-[rgba(238,241,250,0.4)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading handoff access…
            </div>
          ) : handoff.length === 0 ? (
            <p className="mt-4 rounded-xl border border-white/8 bg-white/2 px-3 py-3 text-[11px] text-[rgba(238,241,250,0.45)]">
              No emails are allowed for dashboard handoff yet.
            </p>
          ) : (
            <ul className="mt-4 rounded-xl border border-white/8 divide-y divide-white/5 overflow-hidden">
              {handoff.map((entry) => {
                const busy = handoffBusy === entry.email;
                return (
                  <li key={entry.email} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[#EEF1FA]">{entry.email}</p>
                      <p className="mt-0.5 text-[10px] text-[rgba(238,241,250,0.4)]">
                        {entry.role === "super_admin" ? "Super admin" : "Agency staff"} · added{" "}
                        {formatDate(entry.created_at)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border",
                        entry.active
                          ? "text-[#22C55E] bg-[#22C55E]/15 border-[#22C55E]/30"
                          : "text-[rgba(238,241,250,0.45)] bg-white/5 border-white/10",
                      )}
                    >
                      {entry.active ? "Allowed" : "Revoked"}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setHandoffActive(entry.email, !entry.active)}
                      className={cn(
                        "text-[10px] font-bold px-2.5 py-1 rounded-lg border transition-colors",
                        entry.active
                          ? "text-red-400 border-red-400/30 bg-red-400/5 hover:bg-red-400/10"
                          : "text-[#22C55E] border-[#22C55E]/30 bg-[#22C55E]/5 hover:bg-[#22C55E]/10",
                        busy && "opacity-50 cursor-not-allowed",
                      )}
                    >
                      {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : entry.active ? "Revoke" : "Allow"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 text-[10px] leading-relaxed text-[rgba(238,241,250,0.35)]">
            Revoking stops new handoffs only. Existing sessions and the person's account and
            roles are unchanged.
          </p>
        </div>

        <p className="text-[10px] text-[rgba(238,241,250,0.35)]">
          Click any role badge to grant or revoke. The system blocks removing the last admin.
        </p>
      </div>

      {toast && <ToastBanner msg={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
