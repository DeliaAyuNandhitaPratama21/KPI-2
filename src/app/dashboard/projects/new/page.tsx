"use client";

import { FormEvent, useEffect, useRef, useState, SelectHTMLAttributes } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "../../../../lib/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { createActivityLog } from "../../../../lib/activity-log";

type Client = {
  id: string;
  company_name: string;
};

type User = {
  id: string;
  name: string;
  role: string;
};

const TEXT = {
  label: "block text-sm font-medium text-[#1f1e30]",
  input:
    "h-[54px] w-full rounded-xl border border-[#EEEEEE] bg-white px-4 text-sm text-[#1f1e30] outline-none transition-colors placeholder:text-[#999999] focus:border-[#1f1e30] disabled:cursor-not-allowed disabled:opacity-50",
  textarea:
    "w-full resize-y rounded-xl border border-[#EEEEEE] bg-white px-4 py-3 text-sm leading-6 text-[#1f1e30] outline-none transition-colors placeholder:text-[#999999] focus:border-[#1f1e30] disabled:cursor-not-allowed disabled:opacity-50",
  primaryButton:
    "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-4 text-sm font-[500] text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]",
  secondaryButton:
    "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1f1e30] px-4 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]",
};

const fieldClass = "flex flex-col gap-2";
const formClass =
  "flex max-w-5xl flex-col gap-6 rounded-2xl border border-[#EEEEEE] bg-white p-5 shadow-[0_2px_10px_rgba(31,30,48,0.04)] sm:p-8";

function BackLink() {
  return (
    <div className="mb-6">
      <Link
        href="/dashboard/projects"
        className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#65A30D] transition-colors hover:text-[#4D7C0F]"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m15 18-6-6 6-6" />
        </svg>
        Kembali
      </Link>
    </div>
  );
}

function SelectArrow() {
  return (
    <svg
      className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#777777]"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function CustomSelect({
  children,
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative w-full">
      <select
        {...props}
        className={`${TEXT.input} appearance-none ${className || ""}`}
      >
        {children}
      </select>
      <SelectArrow />
    </div>
  );
}

export default function NewProjectPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [supabase] = useState(() => createClient());

  const [clients, setClients] = useState<Client[]>([]);
  const [projectManagers, setProjectManagers] = useState<User[]>([]);
  const [staffUsers, setStaffUsers] = useState<User[]>([]);
  const [userRole, setUserRole] = useState("");

  const [clientId, setClientId] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectType, setProjectType] = useState("");
  const [description, setDescription] = useState("");
  const [picId, setPicId] = useState("");
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const submitLockRef = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      setError("");

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw new Error(authError.message);

        if (!user) {
          router.replace("/login");
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("users")
          .select("id, name, role")
          .eq("id", user.id)
          .maybeSingle();

        if (profileError) throw new Error(profileError.message);

        const role = String(profile?.role || "").trim();

        if (role !== "Admin") {
          router.replace("/dashboard");
          return;
        }

        const [clientsResult, managersResult, staffResult] =
          await Promise.all([
            supabase
              .from("clients")
              .select("id, company_name")
              .eq("status", "Active")
              .order("company_name"),

            supabase
              .from("users")
              .select("id, name, role")
              .eq("role", "Project Manager")
              .order("created_at", { ascending: true }),

            supabase
              .from("users")
              .select("id, name, role")
              .eq("role", "Staff")
              .order("created_at", { ascending: true }),

          ]);

        if (cancelled) return;

        if (clientsResult.error) throw new Error(clientsResult.error.message);
        if (managersResult.error) throw new Error(managersResult.error.message);
        if (staffResult.error) throw new Error(staffResult.error.message);

        setUserRole(role);

        setClients(clientsResult.data || []);
        setProjectManagers(managersResult.data || []);
        setStaffUsers(staffResult.data || []);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Gagal memuat data proyek.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [supabase, router]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submitLockRef.current || saving) return;

    submitLockRef.current = true;
    setSaving(true);
    setError("");

    try {
      if (!clientId) throw new Error("Silakan pilih klien.");
      if (!projectName.trim()) throw new Error("Nama proyek wajib diisi.");
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Sesi login tidak ditemukan. Silakan login kembali.");
      }

      // Admin menentukan satu Project Manager sebagai PIC proyek.
      const finalPicId = picId;

      if (!finalPicId) {
        throw new Error("Silakan pilih Project Manager.");
      }

      if (!projectManagers.some((manager) => manager.id === finalPicId)) {
        throw new Error("Project Manager yang dipilih tidak valid.");
      }

      // Staff yang dipilih akan disimpan sebagai anggota proyek.
      const validStaffIds = new Set(staffUsers.map((staff) => staff.id));
      if (selectedStaffIds.some((id) => !validStaffIds.has(id))) {
        throw new Error("Staff yang dipilih tidak valid.");
      }

      const publicToken = crypto.randomUUID().replaceAll("-", "");

      const { data: newProject, error: insertError } = await supabase
        .from("projects")
        .insert({
          client_id: clientId,
          project_name: projectName.trim(),
          project_type: projectType || null,
          description: description.trim() || null,

          // Satu Project Manager sebagai PIC proyek.
          pic_id: finalPicId,

          // Penugasan Staff proyek disimpan di project_members.
          // Kolom pic lama tidak digunakan untuk multi-Staff.
          pic: null,

          created_by: user.id,

          // Tanggal proyek akan disinkronkan berdasarkan task.
          start_date: null,
          deadline: null,
          completed_at: null,

          // Status awal ditentukan oleh trigger default proyek (Menunggu Antrian).
          status_manual: false,
          progress: 0,
          public_token: publicToken,
          // Proyek baru otomatis dapat diakses melalui halaman publik.
          // Pengaturan visibilitas proyek dilakukan dari halaman Daftar Proyek.
          public_visibility: true,
        })
        .select("id")
        .single();

      if (insertError) throw new Error(insertError.message);

      // Simpan seluruh Staff terpilih sebagai anggota proyek.
      // Jika penyimpanan anggota gagal, coba batalkan pembuatan proyek agar
      // tidak meninggalkan proyek tanpa anggota yang dipilih.
      if (selectedStaffIds.length > 0) {
        const members = selectedStaffIds.map((staffId) => ({
          project_id: newProject.id,
          user_id: staffId,
        }));

        const { error: membersError } = await supabase
          .from("project_members")
          .insert(members);

        if (membersError) {
          const { error: rollbackError } = await supabase
            .from("projects")
            .delete()
            .eq("id", newProject.id);

          if (rollbackError) {
            throw new Error(
              "Anggota Staff gagal disimpan: " +
                membersError.message +
                ". Penghapusan proyek sementara juga gagal: " +
                rollbackError.message,
            );
          }

          throw new Error(
            "Anggota Staff gagal disimpan. Pembuatan proyek dibatalkan: " +
              membersError.message,
          );
        }
      }

      // Buat 7 milestone standar secara otomatis untuk proyek baru.
      const defaultMilestones = [
        {
          name: "Brief",
          description:
            "Mengumpulkan dan memahami kebutuhan, tujuan, ruang lingkup, serta referensi awal proyek dari klien.",
          sort_order: 1,
        },
        {
          name: "Pengumpulan Materi",
          description:
            "Mengumpulkan materi website seperti teks, gambar, logo, informasi layanan, dan data pendukung.",
          sort_order: 2,
        },
        {
          name: "Development",
          description:
            "Membangun website berdasarkan brief dan materi yang telah disiapkan sesuai kebutuhan proyek.",
          sort_order: 3,
        },
        {
          name: "Approval",
          description:
            "Meminta persetujuan klien terhadap hasil website sebelum melanjutkan ke tahap berikutnya.",
          sort_order: 4,
        },
        {
          name: "Revisi",
          description:
            "Melakukan penyesuaian website berdasarkan masukan dan permintaan perubahan dari klien.",
          sort_order: 5,
        },
        {
          name: "Testing",
          description:
            "Memeriksa fungsi, tampilan, responsivitas, dan memastikan website berjalan sesuai kebutuhan.",
          sort_order: 6,
        },
        {
          name: "Launch",
          description:
            "Mempublikasikan website ke server atau domain tujuan dan memastikan website dapat diakses dengan baik.",
          sort_order: 7,
        },
      ];

      const milestones = defaultMilestones.map((milestone) => ({
        project_id: newProject.id,
        name: milestone.name,
        description: milestone.description,
        status: "Belum Dimulai",
        sort_order: milestone.sort_order,
        // Seluruh milestone standar otomatis ditampilkan kepada klien.
        client_visible: true,
      }));

      const { error: milestoneError } = await supabase
        .from("milestones")
        .insert(milestones);

      if (milestoneError) {
        const { error: rollbackError } = await supabase
          .from("projects")
          .delete()
          .eq("id", newProject.id);

        if (rollbackError) {
          throw new Error(
            "Gagal membuat milestone: " +
              milestoneError.message +
              ". Penghapusan proyek sementara juga gagal: " +
              rollbackError.message,
          );
        }

        throw new Error(
          "Pembuatan proyek dibatalkan karena milestone gagal dibuat: " +
            milestoneError.message,
        );
      }

      // Catat aktivitas setelah proyek, anggota, dan seluruh milestone berhasil dibuat.
      // Pencatatan INSERT proyek dilakukan dari frontend, bukan trigger database.
      try {
        const { error: logError } = await createActivityLog({
          action: "CREATE_PROJECT",
          description: `Menambahkan proyek "${projectName.trim()}".`,
          projectId: newProject.id,
          metadata: {
            project_name: projectName.trim(),
            client_id: clientId,
            project_manager_id: finalPicId,
          },
        });

        if (logError) {
          console.error("Gagal mencatat aktivitas penambahan proyek:", logError);
        }
      } catch (logError) {
        console.error("Gagal mencatat aktivitas penambahan proyek:", logError);
      }

      // Perbarui cache hanya setelah proyek, anggota, dan milestone berhasil disimpan.
      await queryClient.invalidateQueries({ queryKey: ["projects"] });

      router.push("/dashboard/projects?created=1");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menyimpan proyek.",
      );
    } finally {
      submitLockRef.current = false;
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
      <BackLink />

      {error && (
        <div
          role="alert"
          className="mb-6 max-w-4xl rounded-xl border border-red-200 bg-white px-4 py-3 text-sm text-red-600"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className={formClass}>
        {/* KLIEN */}
        <div className={fieldClass}>
          <label htmlFor="client" className={TEXT.label}>
            Nama Klien <span className="text-red-500">*</span>
          </label>

          <CustomSelect
            id="client"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            required
            disabled={loading || saving || clients.length === 0}
          >
            <option value="" disabled hidden>
              Pilih klien
            </option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.company_name}
              </option>
            ))}
          </CustomSelect>

          {clients.length === 0 && (
            <p className="text-xs leading-5 text-[#999999]">
              Belum ada klien aktif. Tambahkan atau aktifkan data klien terlebih
              dahulu.
            </p>
          )}
        </div>

        {/* NAMA PROYEK */}
        <div className={fieldClass}>
          <label htmlFor="projectName" className={TEXT.label}>
            Nama Proyek <span className="text-red-500">*</span>
          </label>
          <input
            id="projectName"
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Masukkan nama proyek"
            className={TEXT.input}
            required
            disabled={saving}
          />
        </div>

        {/* JENIS PROYEK */}
        <div className={fieldClass}>
          <label htmlFor="projectType" className={TEXT.label}>
            Jenis Proyek
          </label>
          <CustomSelect
            id="projectType"
            value={projectType}
            onChange={(e) => setProjectType(e.target.value)}
            disabled={saving}
          >
            <option value="" disabled hidden>
              Pilih jenis proyek
            </option>
            <option value="Company Profile">Company Profile</option>
            <option value="E-Commerce">E-Commerce</option>
            <option value="Landing Page">Landing Page</option>
            <option value="Portfolio">Portfolio</option>
            <option value="Blog">Blog</option>
            <option value="News Portal">News Portal</option>
            <option value="Education">Education</option>
            <option value="Marketplace">Marketplace</option>
            <option value="Booking">Booking</option>
            <option value="Foundation">Foundation</option>
            <option value="Organization">Organization</option>
            <option value="Membership">Membership</option>
            <option value="Personal">Personal</option>
            <option value="Event">Event</option>
            <option value="Custom Website">Custom Website</option>
          </CustomSelect>
        </div>

        {/* DESKRIPSI */}
        <div className={fieldClass}>
          <label htmlFor="description" className={TEXT.label}>
            Deskripsi Proyek
          </label>
          <textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            placeholder="Masukkan detail proyek yang akan dikerjakan"
            className={TEXT.textarea}
            disabled={saving}
          />
        </div>

        {/* PROJECT MANAGER - hanya ditampilkan untuk Admin */}
        {userRole === "Admin" && (
          <div className={fieldClass}>
            <label htmlFor="picId" className={TEXT.label}>
              Project Manager <span className="text-red-500">*</span>
            </label>

            <CustomSelect
              id="picId"
              value={picId}
              onChange={(e) => setPicId(e.target.value)}
              required
              disabled={loading || saving}
            >
              <option value="" disabled hidden>
                Pilih Project Manager
              </option>
              {projectManagers.map((manager) => (
                <option key={manager.id} value={manager.id}>
                  {manager.name}
                </option>
              ))}
            </CustomSelect>
            <p className="text-xs leading-5 text-[#999999]">
              Project Manager bertanggung jawab mengelola proyek dan membagi
              tugas kepada Staff.
            </p>
          </div>
        )}

        {/* ANGGOTA STAFF - dipilih Admin untuk menjadi anggota proyek */}
        {userRole === "Admin" && (
          <div className={fieldClass}>
            <label className={TEXT.label}>Anggota Staff</label>

            <div className="rounded-xl border border-[#EEEEEE] bg-white p-4">
              {staffUsers.length === 0 ? (
                <p className="text-sm text-[#999999]">
                  Belum ada Staff yang tersedia.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {staffUsers.map((staff) => {
                    const checked = selectedStaffIds.includes(staff.id);

                    return (
                      <label
                        key={staff.id}
                        className="flex cursor-pointer items-center gap-3 text-sm text-[#1f1e30]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={loading || saving}
                          onChange={(e) => {
                            setSelectedStaffIds((current) =>
                              e.target.checked
                                ? [...current, staff.id]
                                : current.filter((id) => id !== staff.id),
                            );
                          }}
                          className="h-4 w-4 accent-[#B7FE1A]"
                        />

                        {staff.name}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <p className="text-xs leading-5 text-[#999999]">
              Pilih Staff yang menjadi anggota proyek. Saat membuat tugas,
              Project Manager dapat memilih satu Staff dari daftar anggota ini.
            </p>
          </div>
        )}

        {/* TAUTAN PEMANTAUAN KLIEN */}
        <div className="flex items-start gap-3 rounded-xl border border-[#EEEEEE] bg-[#f7f7f5] p-4">
          <div className="flex flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f1ffcc] text-[#1f1e30]">
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-medium text-[#1f1e30]">
              Tautan Pemantauan Klien
            </p>
            <p className="mt-1 text-sm leading-6 text-[#777777]">
              Tautan pemantauan klien tersedia di halaman Daftar Proyek. Anda
              dapat membuka tautan atau menyalinnya melalui tombol Buka dan
              Copy.
            </p>
          </div>
        </div>

        {/* TOMBOL AKSI */}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => router.push("/dashboard/projects")}
            disabled={saving}
            className={TEXT.secondaryButton}
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className={TEXT.primaryButton}
          >
            {saving ? "Menyimpan..." : "Tambah"}
          </button>
        </div>
      </form>
    </main>
  );
}
