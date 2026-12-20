import { useState } from "react";
import { Database, RefreshCw, Server, Terminal, User, KeyRound, Users, LogOut } from "lucide-react";
import type { SystemStatus, UserPublicInfo } from "@/types";
import { ChangePasswordModal } from "./ChangePasswordModal";
import { UserManagementModal } from "./UserManagementModal";
import { message, request } from "./client";

interface Props {
  status: SystemStatus | null;
  loading: boolean;
  onRefresh: () => void;
  currentUser: UserPublicInfo;
}

export function Header({ status, loading, onRefresh, currentUser }: Props) {
  const [modal, setModal] = useState<"password" | "users" | null>(null);
  const admin = currentUser.role === "admin";

  async function logout() {
    try {
      await request("auth/logout", "POST");
      location.replace("/login");
    } catch (err) {
      alert(message(err));
    }
  }

  return (
    <>
      <header className="bg-white border-b border-slate-200 sm:sticky top-0 z-30 shadow-sm">
        <div className="toolbar max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 text-white p-2.5 rounded-xl shadow-sm"><Database size={23} /></div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">XAMPP MySQL AutoBackup</h1>
              <p className="text-xs text-slate-500">Automated database exporter &amp; schedule manager</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {status && (
              <>
                <span className={`flex items-center gap-1.5 p-2 rounded-lg ${status.mysqlConnected
                  ? "text-emerald-700 bg-emerald-50" : "text-red-700 bg-red-50"}`}>
                  <Server size={14} />{status.mysqlConnected ? `MySQL (${status.dbHost}:${status.dbPort})` : "MySQL Offline"}
                </span>
                <span className={`flex items-center gap-1.5 p-2 rounded-lg ${status.mysqldumpAvailable
                  ? "text-slate-700 bg-slate-50" : "text-amber-700 bg-amber-50"}`}>
                  <Terminal size={14} />{status.mysqldumpAvailable ? "mysqldump Ready" : "mysqldump Not Found"}
                </span>
              </>
            )}
            <button onClick={onRefresh} disabled={loading} className="action" title="Refresh system status and databases">
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />Refresh
            </button>
            <div className="flex items-center gap-1.5 px-1">
              <User size={14} />{currentUser.username}
              <span className={admin ? "text-purple-700" : "text-slate-500"}>{admin ? "Admin" : "Operator"}</span>
            </div>
            {admin && (
              <button onClick={() => setModal("users")} className="action text-purple-700" title="User & Access Management">
                <Users size={14} />Users
              </button>
            )}
            <button onClick={() => setModal("password")} className="action" title="Change Password"><KeyRound size={14} /></button>
            <button onClick={logout} className="action danger" title="Sign Out"><LogOut size={14} /></button>
          </div>
        </div>
      </header>
      {modal === "password" && <ChangePasswordModal onClose={() => setModal(null)} />}
      {modal === "users" && admin && <UserManagementModal currentUserId={currentUser.id} onClose={() => setModal(null)} />}
    </>
  );
}
