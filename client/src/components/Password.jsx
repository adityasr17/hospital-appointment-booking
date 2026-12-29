import { useState } from "react";
import { KeyRound } from "lucide-react";
import { api, logout } from "../api";
import { Modal } from "./Common";

export default function Password() {
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function change(e) {
    e.preventDefault();
    const { currentPassword, newPassword, confirm } = Object.fromEntries(
      new FormData(e.currentTarget),
    );
    if (newPassword !== confirm)
      return setError("The new passwords do not match.");
    setError("");
    setBusy(true);
    try {
      await api("auth/change-password", { currentPassword, newPassword });
      logout();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <>
      <button
        title="Change password"
        aria-label="Change password"
        className="icon"
        onClick={() => {
          setError("");
          setShow(true);
        }}
      >
        <KeyRound size={18} />
      </button>
      {show && (
        <Modal title="Change password" close={() => setShow(false)}>
          <form className="stack" onSubmit={change}>
            <p>Changing your password signs you out on all devices.</p>
            <label>
              Current password
              <input
                type="password"
                name="currentPassword"
                autoComplete="current-password"
                required
              />
            </label>
            <label>
              New password
              <input
                type="password"
                name="newPassword"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                minLength={8}
                required
              />
            </label>
            <label>
              Confirm new password
              <input
                type="password"
                name="confirm"
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              Save and sign out
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
