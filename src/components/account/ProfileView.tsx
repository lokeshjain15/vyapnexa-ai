import { useState } from 'react';
import { Download, KeyRound, LogOut, ShieldCheck, Trash2, UserCheck } from 'lucide-react';
import { LANGUAGES, type AppLanguage, type UserProfile } from '../../domain/saasTypes';
import {
  changeAccountPassword,
  mapFirebaseAuthError,
  reauthenticateAndDeleteFirebaseUser,
  sendPasswordReset,
} from '../../services/firebaseClient';
import { saasApi } from '../../services/saasApi';

interface ProfileViewProps {
  profile: UserProfile;
  isDemoMode: boolean;
  onProfileUpdated: (updated: UserProfile) => void;
  onLogout: () => void;
  onAnnounce: (msg: string) => void;
}

export function ProfileView({
  profile,
  isDemoMode,
  onProfileUpdated,
  onLogout,
  onAnnounce,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [phoneNumber, setPhoneNumber] = useState(profile.phoneNumber);
  const [preferredLanguage, setPreferredLanguage] = useState<AppLanguage>(profile.preferredLanguage);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const initials = (profile.displayName || 'M')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode) {
      onAnnounce('Profile editing is disabled in public Demo Mode.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const res = await saasApi.updateProfile({ displayName, phoneNumber, preferredLanguage });
      onProfileUpdated(res.profile);
      onAnnounce('Updated your profile.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode) return;
    setError(null);
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    try {
      await changeAccountPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      onAnnounce('Password updated successfully.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    }
  };

  const handleExportAll = async () => {
    if (isDemoMode) {
      onAnnounce('Use Inventory -> Export JSON Backup in Demo Mode.');
      return;
    }
    try {
      const data = await saasApi.exportAllData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vyapnexa-account-export.json`;
      a.click();
      URL.revokeObjectURL(url);
      onAnnounce('Downloaded your personal and business data.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleDeleteAccount = async () => {
    if (isDemoMode) return;
    if (deleteConfirm !== 'DELETE MY ACCOUNT') {
      setError('Type DELETE MY ACCOUNT exactly to confirm deletion.');
      return;
    }
    setError(null);
    try {
      await saasApi.deleteAccountData();
      await reauthenticateAndDeleteFirebaseUser(
        profile.authProvider === 'password' ? deletePassword : undefined,
      );
      onLogout();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">My Profile</h1>
          <p className="text-xs text-slate-500">
            Manage your merchant identity, security preferences, and personal data.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Sign Out
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Summary Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-3">
            {profile.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                className="h-14 w-14 rounded-full object-cover ring-2 ring-emerald-700/20"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-800 text-lg font-bold text-white">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-slate-900">{profile.displayName}</p>
              <p className="truncate text-xs text-slate-500">{profile.email}</p>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <div className="flex items-center justify-between">
              <span>Auth Provider</span>
              <span className="font-semibold capitalize text-slate-800">{profile.authProvider}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Email Verification</span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {profile.emailVerified ? 'Verified' : 'Pending'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Member Since</span>
              <span className="font-medium text-slate-800">
                {profile.createdAt.slice(0, 10)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleExportAll()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download My Data (JSON)
          </button>
        </div>

        {/* Edit Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 lg:col-span-2"
        >
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <UserCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            Personal Information
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Full Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Phone Number</label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Preferred Language</label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as AppLanguage)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || isDemoMode}
              className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>

      {/* Password & Danger Zone */}
      {!isDemoMode && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <KeyRound className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              Password &amp; Security
            </h2>
            {profile.authProvider === 'google' ? (
              <p className="text-xs text-slate-600">
                Your account uses Google Sign-In. Manage your password directly in your Google Account settings.
              </p>
            ) : (
              <form onSubmit={handleChangePassword} className="space-y-3">
                <input
                  type="password"
                  placeholder="Current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="password"
                  placeholder="New password (min 8 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                  >
                    Update Password
                  </button>
                  <button
                    type="button"
                    onClick={() => void sendPasswordReset(profile.email).then(() => onAnnounce('Password reset email sent.'))}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Send Reset Email
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-5 space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-rose-900">
              <Trash2 className="h-4 w-4 text-rose-700" aria-hidden="true" />
              Delete Account
            </h2>
            <p className="text-xs text-rose-800">
              Permanently deletes your user profile, store settings, inventory, orders, and audit logs.
            </p>
            <input
              type="text"
              placeholder="Type DELETE MY ACCOUNT"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              className="w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs"
            />
            {profile.authProvider === 'password' && (
              <input
                type="password"
                placeholder="Confirm current password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                className="w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs"
              />
            )}
            <button
              type="button"
              onClick={() => void handleDeleteAccount()}
              className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
            >
              Permanently Delete Account
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
