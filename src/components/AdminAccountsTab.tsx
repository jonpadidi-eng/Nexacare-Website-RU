import React, { useState } from 'react';
import { KeyRound, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import type { AdminAccountSummary } from '../types/puskesmas';
import { PasswordInput } from './PasswordInput';

interface AdminAccountsTabProps {
  accounts: AdminAccountSummary[];
  maxAdmins: number;
  currentUsername: string;
  token: string;
  onUpdated: () => void;
}

export const AdminAccountsTab: React.FC<AdminAccountsTabProps> = ({
  accounts,
  maxAdmins,
  currentUsername,
  token,
  onUpdated,
}) => {
  const [fullName, setFullName] = useState('');
  const [roleLabel, setRoleLabel] = useState('Admin Pelayanan');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Password change modal/inline state
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const remainingSlots = Math.max(0, maxAdmins - accounts.length);

  async function handleAddAdmin(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (password.length < 8) {
      setFeedback({ type: 'error', text: 'Kata sandi admin minimal 8 karakter.' });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ type: 'error', text: 'Konfirmasi kata sandi tidak cocok.' });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ fullName, roleLabel, username, password }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: 'error', text: json.error || 'Gagal menambahkan akun admin.' });
      } else {
        setFullName('');
        setRoleLabel('Admin Pelayanan');
        setUsername('');
        setPassword('');
        setConfirmPassword('');
        setFeedback({
          type: 'success',
          text: 'Akun admin baru berhasil ditambahkan dan siap digunakan untuk masuk.',
        });
        onUpdated();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Gangguan jaringan saat menambahkan admin.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent, id: string) {
    e.preventDefault();
    setFeedback(null);

    if (newPassword.length < 8) {
      setFeedback({ type: 'error', text: 'Kata sandi baru minimal 8 karakter.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setFeedback({ type: 'error', text: 'Konfirmasi kata sandi baru tidak cocok.' });
      return;
    }

    setResetting(true);
    try {
      const res = await fetch(`/api/admin/accounts/${id}/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ newPassword }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: 'error', text: json.error || 'Gagal memperbarui kata sandi.' });
      } else {
        setResetTargetId(null);
        setNewPassword('');
        setConfirmNewPassword('');
        setFeedback({ type: 'success', text: 'Kata sandi akun admin berhasil diperbarui.' });
        onUpdated();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Gangguan jaringan saat memperbarui kata sandi.' });
    } finally {
      setResetting(false);
    }
  }

  async function handleDeleteAdmin(acct: AdminAccountSummary) {
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/accounts/${acct.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: 'error', text: json.error || 'Gagal menghapus akun admin.' });
      } else {
        setConfirmDeleteId(null);
        if (resetTargetId === acct.id) {
          setResetTargetId(null);
          setNewPassword('');
          setConfirmNewPassword('');
        }
        setFeedback({ type: 'success', text: `Akun admin "${acct.username}" berhasil dihapus.` });
        onUpdated();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Gangguan jaringan saat menghapus akun admin.' });
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Add Admin Form (up to 3 Admins) */}
      <form
        onSubmit={handleAddAdmin}
        className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-display font-bold text-slate-900">
            Tambah Petugas Admin
          </h2>
          <span className="font-mono-tabular text-xs font-semibold text-slate-700">
            {accounts.length} / {maxAdmins} Orang
          </span>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Portal ini mendukung maksimal <strong>{maxAdmins} orang pengelola admin</strong> (Admin
          Utama ditambah 2 orang admin pengelola lainnya) dengan username dan kata sandi
          masing-masing.
        </p>

        {feedback && (
          <div
            role="status"
            className={`p-3 rounded-lg border text-xs ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {remainingSlots === 0 ? (
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 leading-relaxed flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <span>
              Kuota maksimal <strong>{maxAdmins} orang Admin</strong> telah terpenuhi. Hapus salah
              satu akun di daftar sebelah kanan apabila ingin mengganti petugas admin.
            </span>
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="newAdminName" className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lengkap Petugas
              </label>
              <input
                id="newAdminName"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Mis. Ns. Marlina Tandi, S.Kep."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="newAdminUser" className="block text-xs font-semibold text-slate-700 mb-1">
                  Username Login
                </label>
                <input
                  id="newAdminUser"
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Mis. admin2"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label htmlFor="newAdminRole" className="block text-xs font-semibold text-slate-700 mb-1">
                  Bidang / Peran
                </label>
                <input
                  id="newAdminRole"
                  type="text"
                  required
                  maxLength={60}
                  value={roleLabel}
                  onChange={(e) => setRoleLabel(e.target.value)}
                  placeholder="Mis. Admin Promkes"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
            </div>

            <div>
              <label htmlFor="newAdminPass" className="block text-xs font-semibold text-slate-700 mb-1">
                Kata Sandi (min. 8 karakter)
              </label>
              <PasswordInput
                id="newAdminPass"
                required
                minLength={8}
                value={password}
                onChange={setPassword}
                placeholder="Minimal 8 karakter"
                autoComplete="new-password"
              />
            </div>

            <div>
              <label htmlFor="newAdminPassConfirm" className="block text-xs font-semibold text-slate-700 mb-1">
                Konfirmasi Kata Sandi
              </label>
              <PasswordInput
                id="newAdminPassConfirm"
                required
                minLength={8}
                value={confirmPassword}
                onChange={setConfirmPassword}
                placeholder="Ulangi kata sandi"
                autoComplete="new-password"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg min-h-[44px] inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <UserPlus className="w-4 h-4" />
              <span>
                {saving
                  ? 'Menambahkan Admin...'
                  : `Tambah Admin (${remainingSlots} slot tersisa)`}
              </span>
            </button>
          </>
        )}
      </form>

      {/* Registered Admin List */}
      <div className="lg:col-span-7 space-y-3">
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-display font-bold text-slate-900">
              Daftar Akun Petugas Resmi UPTD Puskesmas Ranteuma
            </h3>
            <p className="text-xs text-slate-500">
              Akses dibatasi khusus petugas Puskesmas Ranteuma; setiap perubahan tercatat pada log aktivitas.
            </p>
          </div>
          <span className="font-mono-tabular text-xs font-semibold text-slate-700 shrink-0">
            {accounts.length} / {maxAdmins} Aktif
          </span>
        </div>

        {accounts.map((acct, idx) => {
          const isSelf = acct.username === currentUsername;
          const isResettingThis = resetTargetId === acct.id;

          return (
            <div
              key={acct.id}
              className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs text-slate-500">
                    <span className="font-mono-tabular font-semibold text-slate-700">
                      Admin {idx + 1}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-semibold text-teal-800">{acct.roleLabel}</span>
                    {isSelf && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="font-semibold text-sky-700">Sedang Masuk</span>
                      </>
                    )}
                  </p>
                  <h4 className="text-sm font-display font-bold text-slate-900">{acct.fullName}</h4>
                  <p className="text-xs text-slate-600 font-mono-tabular">
                    Username: {acct.username}
                  </p>
                </div>

                {!acct.isEnvPrimary && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setFeedback(null);
                        setConfirmDeleteId(null);
                        if (isResettingThis) {
                          setResetTargetId(null);
                        } else {
                          setResetTargetId(acct.id);
                          setNewPassword('');
                          setConfirmNewPassword('');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 min-h-[36px]"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{isResettingThis ? 'Batal' : 'Ubah Sandi'}</span>
                    </button>

                    {!isSelf &&
                      (confirmDeleteId === acct.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleDeleteAdmin(acct)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-700 text-white hover:bg-rose-800 min-h-[36px]"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 min-h-[36px]"
                          >
                            Batal
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(acct.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 min-h-[36px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {isResettingThis && (
                <form
                  onSubmit={(e) => handleResetPassword(e, acct.id)}
                  className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  <div>
                    <label
                      htmlFor={`reset-pass-${acct.id}`}
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Kata Sandi Baru
                    </label>
                    <PasswordInput
                      id={`reset-pass-${acct.id}`}
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={setNewPassword}
                      placeholder="Minimal 8 karakter"
                      autoComplete="new-password"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`reset-confirm-${acct.id}`}
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Ulangi Kata Sandi Baru
                    </label>
                    <PasswordInput
                      id={`reset-confirm-${acct.id}`}
                      required
                      minLength={8}
                      value={confirmNewPassword}
                      onChange={setConfirmNewPassword}
                      placeholder="Ulangi kata sandi"
                      autoComplete="new-password"
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={resetting}
                      className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg min-h-[38px] disabled:opacity-60"
                    >
                      {resetting ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
