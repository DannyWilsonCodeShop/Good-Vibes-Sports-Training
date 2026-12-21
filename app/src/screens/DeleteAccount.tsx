import { useState } from 'react';
import { deleteAccountData } from '../aws/api';
import { deleteCurrentUser } from '../aws/auth';
import { clearLocalData, type AppData } from '../store';

/** In-app account deletion: all records in AWS, the login, and the data on this phone. */
export function DeleteAccount({ data, onDeleted }: { data: AppData; onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await deleteAccountData();
      await deleteCurrentUser();
      clearLocalData(data.user.sub);
      onDeleted();
    } catch (e) {
      setError(navigator.onLine ? `Could not delete: ${(e as Error).message}` : 'You are offline. Connect to delete your account.');
      setBusy(false);
    }
  }

  return (
    <>
      <button className="text-btn danger" onClick={() => setOpen(true)}>
        Delete account
      </button>
      {open && (
        <div className="overlay" onClick={() => !busy && setOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="grabber" />
            <h2 style={{ fontSize: '1.3rem' }}>Delete your account?</h2>
            <p className="muted small">
              This permanently deletes your login and every workout, set and measurement saved to your account, on this phone and in the cloud. It
              cannot be undone. Export your records first if you want a copy.
            </p>
            <label className="field">
              Type DELETE to confirm
              <input value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" />
            </label>
            {error && <p className="error">{error}</p>}
            <div className="stack">
              <button className="done-btn" style={{ background: 'var(--danger)' }} disabled={typed.trim() !== 'DELETE' || busy} onClick={run}>
                {busy ? 'Deleting…' : 'Delete account permanently'}
              </button>
              <button className="secondary" disabled={busy} onClick={() => setOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
