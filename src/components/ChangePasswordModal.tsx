import { useEffect, useState, type FormEvent } from "react";
import { Modal } from "./Modal";
import { StatusAlert } from "./StatusAlert";
import { message, request } from "./client";

export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(onClose, 1500);
    return () => clearTimeout(timer);
  }, [saved, onClose]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const { oldPassword, newPassword, confirmPassword } = Object.fromEntries(new FormData(form));
    if (newPassword !== confirmPassword) return setError("New passwords do not match");
    setLoading(true);
    setError("");
    try {
      await request("auth/change-password", "POST", { oldPassword, newPassword });
      form.reset();
      setSaved(true);
    } catch (err) {
      setError(message(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title="Change Password" width="max-w-md" onClose={onClose}>
      {error && <StatusAlert type="error" message={error} />}
      {saved && <StatusAlert type="success" message="Password updated successfully" />}
      <form onSubmit={submit} className="space-y-4">
        {[["oldPassword", "Current Password"], ["newPassword", "New Password"], ["confirmPassword", "Confirm New Password"]]
          .map(([name, label]) => (
            <label key={name} className="block font-medium">
              {label}
              <input className="field mt-1" name={name} type="password" required minLength={name === "oldPassword" ? 1 : 6}
                autoComplete={name === "oldPassword" ? "current-password" : "new-password"} />
            </label>
          ))}
        <div className="flex justify-end gap-2">
          <button type="button" className="action" onClick={onClose}>Cancel</button>
          <button className="action primary" disabled={loading || saved}>{loading ? "Updating..." : "Update Password"}</button>
        </div>
      </form>
    </Modal>
  );
}
