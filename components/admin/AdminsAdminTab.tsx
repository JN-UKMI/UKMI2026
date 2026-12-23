"use client";

import { useState, useEffect, useMemo } from "react";
import {
  ShieldCheck,
  UserPlus,
  Trash2,
  Edit2,
  Mail,
  Shield,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
  Lock,
  Check,
} from "lucide-react";
import {
  ADMIN_ROLES,
  ADMIN_TAB_LABELS,
  SUPER_ADMIN_ROLES,
  getAllowedTabs,
  isSuperAdmin,
  normalizeAdminRoles,
  parseAdminRoles,
  serializeAdminRoles,
  type AdminRole,
} from "@/lib/admin-roles";

interface AdminItem {
  id: string;
  email: string;
  role: string;
  roles?: AdminRole[];
  isEnv: boolean;
  isDb: boolean;
  dbId: string | null;
  created_at: string | null;
}

const BIDANG_ROLES = ADMIN_ROLES.filter(
  (r) => !SUPER_ADMIN_ROLES.includes(r)
);

export function AdminsAdminTab() {
  const [admins, setAdmins] = useState<AdminItem[]>([]);
  const [currentAdminEmail, setCurrentAdminEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Form State
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingIsEnv, setEditingIsEnv] = useState(false);
  const [editingIsSelf, setEditingIsSelf] = useState(false);
  const [email, setEmail] = useState("");
  const [selectedRoles, setSelectedRoles] = useState<AdminRole[]>(["Admin"]);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const effectiveTabs = useMemo(
    () => getAllowedTabs(selectedRoles),
    [selectedRoles]
  );

  const fetchAdmins = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/admins");
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal mengambil daftar admin.");
      setAdmins(json.data?.admins || []);
      setCurrentAdminEmail(json.data?.currentAdminEmail || "");
    } catch (err: any) {
      setError(err?.message || "Gagal memuat daftar admin.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch on mount
    fetchAdmins();
  }, []);

  const resetForm = () => {
    setIsEditing(false);
    setEditingId(null);
    setEditingIsEnv(false);
    setEditingIsSelf(false);
    setEmail("");
    setSelectedRoles(["Admin"]);
  };

  const toggleRole = (targetRole: AdminRole) => {
    if (editingIsEnv && targetRole === "Admin") {
      return;
    }
    setSelectedRoles((prev) => {
      const exists = prev.includes(targetRole);
      const next = exists
        ? prev.filter((r) => r !== targetRole)
        : [...prev, targetRole];
      return normalizeAdminRoles(next);
    });
  };

  const handleStartEdit = (admin: AdminItem) => {
    const parsedRoles =
      Array.isArray(admin.roles) && admin.roles.length > 0
        ? normalizeAdminRoles(admin.roles)
        : parseAdminRoles(admin.role, {
            isEnv: admin.isEnv,
            fallbackToAdminIfEmpty: true,
          });
    setIsEditing(true);
    setEditingId(admin.id);
    setEditingIsEnv(admin.isEnv);
    setEditingIsSelf(
      admin.email.trim().toLowerCase() === currentAdminEmail.trim().toLowerCase()
    );
    setEmail(admin.email);
    setSelectedRoles(parsedRoles.length > 0 ? parsedRoles : ["Admin"]);
    setError("");
    setSuccess("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!email.trim()) {
      setError("Alamat email wajib diisi.");
      return;
    }

    if (selectedRoles.length === 0) {
      setError("Pilih minimal satu role untuk akun ini.");
      return;
    }

    setSubmitting(true);

    try {
      const url = "/api/admin/admins";
      const method = isEditing ? "PUT" : "POST";
      const serialized = serializeAdminRoles(selectedRoles);
      const payload = isEditing
        ? {
            id: editingId,
            email: email.trim().toLowerCase(),
            name: serialized,
            roles: selectedRoles,
          }
        : {
            email: email.trim().toLowerCase(),
            name: serialized,
            roles: selectedRoles,
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal memproses data admin.");

      setSuccess(
        isEditing
          ? "Data akun admin berhasil diperbarui!"
          : "Email admin baru berhasil ditambahkan!"
      );
      resetForm();
      fetchAdmins();
    } catch (err: any) {
      setError(err?.message || "Terjadi kesalahan saat menyimpan data admin.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAdmin = async (admin: AdminItem) => {
    if (admin.email.toLowerCase() === currentAdminEmail.toLowerCase()) {
      alert("Anda tidak dapat menghapus akun email Anda sendiri.");
      return;
    }

    if (admin.isEnv && !admin.isDb) {
      alert(
        "Akun Super Admin sistem (.env) tidak dapat dihapus dari panel web."
      );
      return;
    }

    if (!confirm(`Hapus akses admin untuk "${admin.email}"?`)) return;

    setDeletingId(admin.id);
    setError("");
    setSuccess("");

    try {
      const res = await fetch("/api/admin/admins", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: admin.dbId || admin.id }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Gagal menghapus admin.");

      setSuccess("Akses admin berhasil dicabut.");
      fetchAdmins();
    } catch (err: any) {
      setError(err?.message || "Gagal menghapus admin.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Notifications */}
      {success && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-2xl flex items-center gap-2 text-sm font-semibold">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{success}</span>
        </div>
      )}
      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 rounded-2xl flex items-center gap-2 text-sm font-semibold">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Form Tambah / Edit Admin */}
      <div className="bg-white dark:bg-gray-900 border-2 border-forest-600/30 dark:border-lime/30 rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-black text-forest-900 dark:text-lime flex items-center gap-2">
            {isEditing ? (
              <>
                <Edit2 className="w-6 h-6 text-forest-600 dark:text-lime" />
                <span>Edit Akun Admin</span>
              </>
            ) : (
              <>
                <UserPlus className="w-6 h-6 text-forest-600 dark:text-lime" />
                <span>Tambah Email Admin Baru</span>
              </>
            )}
          </h2>

          {isEditing && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white bg-gray-100 dark:bg-gray-800 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Batal Edit</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
              Email Akun Google *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={editingIsEnv || editingIsSelf}
                placeholder="pengurus@gmail.com"
                className="w-full pl-10 pr-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:ring-2 focus:ring-forest-600/40 dark:focus:ring-lime/50 focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                Role (Bisa pilih lebih dari satu) *
              </label>
              <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                {selectedRoles.length} role dipilih
              </span>
            </div>

            {editingIsEnv && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-xl px-3 py-2 font-medium">
                Akun ini terdaftar di <code className="font-mono">.env</code> sehingga role <strong>Admin</strong> (Super Admin) selalu aktif secara otomatis.
              </p>
            )}

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-forest-700 dark:text-lime">
                Super Admin (Akses Semua Tab)
              </p>
              <div className="flex flex-wrap gap-2">
                {SUPER_ADMIN_ROLES.map((r) => {
                  const checked = selectedRoles.includes(r);
                  const locked = editingIsEnv && r === "Admin";
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => toggleRole(r)}
                      disabled={locked}
                      aria-pressed={checked}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer disabled:cursor-not-allowed ${
                        checked
                          ? "bg-forest-600 dark:bg-lime text-white dark:text-forest-950 border-forest-600 dark:border-lime shadow-xs"
                          : "bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-forest-400 dark:hover:border-lime/50"
                      }`}
                    >
                      {checked ? (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Shield className="w-3.5 h-3.5 shrink-0 opacity-50" />
                      )}
                      <span>{r}</span>
                      {locked && <Lock className="w-3 h-3 opacity-80" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Pengurus &amp; Bidang (Akses Khusus + 4 Fitur Bersama)
              </p>
              <div className="flex flex-wrap gap-2">
                {BIDANG_ROLES.map((r) => {
                  const checked = selectedRoles.includes(r);
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => toggleRole(r)}
                      aria-pressed={checked}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        checked
                          ? "bg-forest-600 dark:bg-lime text-white dark:text-forest-950 border-forest-600 dark:border-lime shadow-xs"
                          : "bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-forest-400 dark:hover:border-lime/50"
                      }`}
                    >
                      {checked ? (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Shield className="w-3.5 h-3.5 shrink-0 opacity-50" />
                      )}
                      <span>{r}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Ringkasan izin efektif dari gabungan role */}
            <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200/80 dark:border-gray-700/70 space-y-2">
              <p className="text-[11px] font-bold text-gray-600 dark:text-gray-300">
                Akses Tab Efektif ({effectiveTabs.length}/11):
              </p>
              {effectiveTabs.length === 0 ? (
                <p className="text-xs text-red-500 font-semibold">
                  Pilih minimal 1 role agar akun memiliki akses.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {effectiveTabs.map((tab) => (
                    <span
                      key={tab}
                      className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white dark:bg-gray-900 text-forest-800 dark:text-lime border border-forest-200/70 dark:border-lime/25"
                    >
                      {ADMIN_TAB_LABELS[tab]}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 flex items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 bg-forest-600 dark:bg-lime text-white dark:text-forest-950 font-bold rounded-xl shadow-sm hover:shadow-md transition-all flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50 text-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : isEditing ? (
                <>
                  <Edit2 className="w-4 h-4" />
                  <span>Simpan Perubahan</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Beri Akses Admin</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Tabel Daftar Admin */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-black text-forest-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-forest-600 dark:text-lime" />
            <span>Daftar Akun Admin ({admins.length})</span>
          </h3>
          <button
            onClick={fetchAdmins}
            className="text-xs font-bold text-forest-600 dark:text-lime hover:underline cursor-pointer"
          >
            Segarkan
          </button>
        </div>

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center text-gray-400 gap-2">
            <Loader2 className="w-8 h-8 animate-spin text-forest-600 dark:text-lime" />
            <span className="text-xs font-bold">Memuat daftar admin...</span>
          </div>
        ) : admins.length === 0 ? (
          <div className="py-12 text-center text-gray-400 text-sm font-semibold">
            Belum ada akun admin terdaftar.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-gray-200 dark:border-gray-800 text-gray-400 uppercase text-[10px] sm:text-xs">
                <tr>
                  <th className="py-3 px-3">Email</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800/60 font-medium">
                {admins.map((item) => {
                  const isSelf =
                    item.email.toLowerCase() === currentAdminEmail.toLowerCase();

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-gray-50/50 dark:hover:bg-gray-800/30 transition-colors"
                    >
                      {/* Kolom 1: Email */}
                      <td className="py-3.5 px-3 font-bold text-gray-900 dark:text-white">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{item.email}</span>
                          {isSelf && (
                            <span className="px-2 py-0.5 bg-forest-600 text-white rounded-md text-[10px] font-bold">
                              Anda
                            </span>
                          )}
                          {item.isEnv && (
                            <span className="px-2 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 rounded-md text-[10px] font-bold">
                              .env
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Kolom 2: Role */}
                      <td className="py-3.5 px-3">
                        {(() => {
                          const resolvedRoles =
                            Array.isArray(item.roles) && item.roles.length > 0
                              ? item.roles
                              : parseAdminRoles(item.role, {
                                  isEnv: item.isEnv,
                                  fallbackToAdminIfEmpty: true,
                                });
                          if (resolvedRoles.length === 0) {
                            return (
                              <span
                                className="px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-800/70"
                                title={`Nilai kolom role tidak dikenali: "${item.role}"`}
                              >
                                <AlertCircle className="w-3 h-3 shrink-0" />
                                <span>Role tidak valid — perlu diatur ulang</span>
                              </span>
                            );
                          }
                          return (
                            <div className="flex flex-wrap gap-1.5">
                              {resolvedRoles.map((r) => (
                                <span
                                  key={r}
                                  className={`px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 ${
                                    isSuperAdmin([r])
                                      ? "bg-forest-600 text-white dark:bg-lime dark:text-forest-950"
                                      : "bg-forest-100 text-forest-800 dark:bg-lime/20 dark:text-lime"
                                  }`}
                                >
                                  <Shield className="w-3 h-3 shrink-0" />
                                  <span>{r}</span>
                                </span>
                              ))}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Kolom 3: Aksi (Edit & Hapus) */}
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {/* Tombol Edit */}
                          <button
                            onClick={() => handleStartEdit(item)}
                            className="p-1.5 text-gray-600 dark:text-gray-300 hover:text-forest-600 dark:hover:text-lime hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors cursor-pointer"
                            title="Edit Role / Email"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>

                          {/* Tombol Hapus */}
                          {isSelf || (item.isEnv && !item.isDb) ? (
                            <span
                              className="p-1.5 text-gray-300 dark:text-gray-600 cursor-not-allowed"
                              title={
                                isSelf
                                  ? "Akun sedang digunakan"
                                  : "Akun Super Admin sistem (.env) tidak dapat dihapus dari panel web"
                              }
                            >
                              <Lock className="w-4 h-4 inline-block" />
                            </span>
                          ) : (
                            <button
                              onClick={() => handleDeleteAdmin(item)}
                              disabled={deletingId === item.id}
                              className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                              title="Hapus Akses Admin"
                            >
                              {deletingId === item.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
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
      </div>
    </div>
  );
}
