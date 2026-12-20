import { useEffect, useState, type FormEvent } from "react";
import { Key, Power, RefreshCw, Trash2, UserPlus } from "lucide-react";
import type { UserPublicInfo } from "@/types";
import { Modal } from "./Modal";
import { StatusAlert } from "./StatusAlert";
import { message, request } from "./client";

interface Props {
  onClose: () => void;
  currentUserId: string;
}

export function UserManagementModal({ onClose, currentUserId }: Props) {
  const [users, setUsers] = useState<UserPublicInfo[]>([]);
  const [editing, setEditing] = useState<UserPublicInfo | "new" | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    request<{ users: UserPublicInfo[] }>("users").then(data => setUsers(data.users))
      .catch(err => setError(message(err))).finally(() => setBusy(false));
  }, []);

  function edit(user: typeof editing) {
    setEditing(user);
    setError("");
    setSuccess("");
  }

  async function update(method: "POST" | "PUT" | "DELETE", values: Record<string, unknown>, notice: string) {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      if (method === "DELETE") {
        await request("users?id=" + encodeURIComponent(String(values.id)), method);
        setUsers(list => list.filter(user => user.id !== values.id));
      } else {
        const { user } = await request<{ user: UserPublicInfo }>("users", method, values);
        setUsers(list => method === "POST" ? [...list, user] : list.map(item => item.id === user.id ? user : item));
        if (user.id === currentUserId) location.replace("/login");
      }
      setEditing(null);
      setSuccess(notice);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    if (editing === "new") update("POST", form, "User created successfully");
    else if (editing) update("PUT", { id: editing.id, ...form }, "Password reset successfully");
  }

  function remove(user: UserPublicInfo) {
    if (confirm(`Delete user "${user.username}"?`)) update("DELETE", { id: user.id }, "User deleted");
  }

  return (
    <Modal title="User & Access Management" width="max-w-3xl" onClose={onClose}>
      {error && <StatusAlert type="error" message={error} />}
      {success && <StatusAlert type="success" message={success} />}
      <div className="toolbar">
        <h3 className="font-semibold">System Accounts ({users.length})</h3>
        <button className="action purple" onClick={() => edit(editing === "new" ? null : "new")} disabled={busy}>
          <UserPlus size={14} />{editing === "new" ? "Cancel" : "Add User"}
        </button>
      </div>
      {editing && (
        <form key={editing === "new" ? "new" : editing.id} onSubmit={save}
          className="bg-slate-50 rounded-lg border border-slate-200 p-4 space-y-3">
          <h3 className="font-semibold">
            {editing === "new" ? "Create New Account" : "Reset Password for " + editing.username}
          </h3>
          {editing === "new" ? (
            <div className="grid sm:grid-cols-3 gap-3">
              <label>Username<input name="username" className="field mt-1" required minLength={3} autoComplete="off" /></label>
              <label>Password<input name="password" type="password" className="field mt-1" required minLength={6}
                placeholder="Min 6 characters" autoComplete="new-password" /></label>
              <label>Role
                <select name="role" className="field mt-1">
                  <option value="operator">Operator (Standard)</option>
                  <option value="admin">Admin (Full Access)</option>
                </select>
              </label>
            </div>
          ) : (
            <input name="newPassword" type="password" className="field" required minLength={6} autoComplete="new-password"
              aria-label="New password" placeholder="Enter new password for this user" />
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="action" onClick={() => edit(null)} disabled={busy}>Cancel</button>
            <button className="action primary" disabled={busy}>
              {busy ? "Saving..." : editing === "new" ? "Save Account" : "Confirm Reset"}
            </button>
          </div>
        </form>
      )}
      {busy && !users.length ? (
        <p className="empty"><RefreshCw size={16} className="inline animate-spin" /> Loading users...</p>
      ) : (
        <div className="overflow-auto rounded-lg border border-slate-200">
          <table className="data-table">
            <thead>
              <tr>{["User", "Role", "Status", "Last Login", "Actions"].map(label => <th key={label}>{label}</th>)}</tr>
            </thead>
            <tbody>
              {users.map(user => {
                const self = user.id === currentUserId;
                const root = user.username === "admin";
                return (
                  <tr key={user.id}>
                    <td className="font-medium">{user.username}{self && " (You)"}</td>
                    <td className={user.role === "admin" ? "text-purple-700" : ""}>{user.role === "admin" ? "Admin" : "Operator"}</td>
                    <td className={user.active ? "text-emerald-700" : "text-slate-500"}>{user.active ? "Active" : "Disabled"}</td>
                    <td>{user.lastLogin ? new Date(user.lastLogin).toLocaleString() : "Never"}</td>
                    <td>
                      <div className="flex gap-1">
                        <button className="action" disabled={busy} onClick={() => edit(user)} title={"Reset password for " + user.username}>
                          <Key size={14} />
                        </button>
                        {!root && (
                          <button className="action" disabled={busy} title={user.active ? "Disable account" : "Enable account"}
                            onClick={() => update("PUT", { id: user.id, active: !user.active }, "Account updated")}>
                            <Power size={14} />
                          </button>
                        )}
                        {!root && !self && (
                          <button className="action danger" disabled={busy} title={"Delete user " + user.username} onClick={() => remove(user)}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="text-right"><button className="action" onClick={onClose}>Close</button></div>
    </Modal>
  );
}
