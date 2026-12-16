"use client";

import { FormEvent, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import type { SelectHTMLAttributes } from "react";
import { createClient } from "../../../../../lib/supabase/client";
import { createActivityLog } from "../../../../../lib/activity-log";

type Client = {
  id: string;
  company_name: string;
};

type User = {
  id: string;
  name: string;
  role: string;
};

type ProjectStatus = {
  id: string;
  name: string;
};

type Project = {
  client_id: string;
  project_name: string;
  project_type: string | null;
  description: string | null;
  pic_id: string | null;
  start_date: string | null;
  deadline: string | null;
  status_id: string | number | null;
  progress: number;
  public_token: string | null;
  public_visibility: boolean;
  status_manual: boolean;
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

const dateInputClass = `${TEXT.input} !pr-4 cursor-pointer [color-scheme:light] [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-100 [&::-webkit-calendar-picker-indicator]:brightness-0`;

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

export default function EditProjectPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [supabase] = useState(() => createClient());

  const projectId = String(params.id);

  const [userRole, setUserRole] = useState("");
  const [clients, setClients] = useState<Client[]>([]);
  const [projectManagers, setProjectManagers] = useState<User[]>([]);
  const [staffUsers, setStaffUsers] = useState<User[]>([]);
  const [statuses, setStatuses] = useState<ProjectStatus[]>([]);

  const [clientId, setClientId] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectType, setProjectType] = useState("");
  const [description, setDescription] = useState("");
  const [picId, setPicId] = useState("");
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState("");
  const [deadline, setDeadline] = useState("");
  const [statusId, setStatusId] = useState("");
  const [statusManual, setStatusManual] = useState(false);

  const [publicToken, setPublicToken] = useState("");
  const [publicVisibility, setPublicVisibility] = useState(true);
  const [initialValues, setInitialValues] = useState<{
    clientId: string;
    projectName: string;
    projectType: string;
    description: string;
    picId: string;
    selectedStaffIds: string[];
    startDate: string;
    deadline: string;
    statusId: string;
    statusManual: boolean;
    publicVisibility: boolean;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [showRegenerateConfirm, setShowRegenerateConfirm] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [pendingSuccessMessage, setPendingSuccessMessage] = useState("");

  // Scroll ke atas terlebih dahulu, lalu tampilkan notifikasi sukses.
  useEffect(() => {
    if (!pendingSuccessMessage) return;

    let fallbackTimeout: number | undefined;

    const showNotification = () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);
      setSuccessMessage(pendingSuccessMessage);
      setPendingSuccessMessage("");
    };

    // Jika sudah berada di paling atas, tampilkan notifikasi langsung.
    if (window.scrollY <= 0) {
      showNotification();
      return;
    }

    // Tampilkan notifikasi setelah proses scroll ke atas selesai.
    window.addEventListener("scrollend", showNotification, { once: true });
    window.scrollTo({ top: 0, behavior: "smooth" });

    // Fallback untuk browser yang belum mendukung event scrollend.
    fallbackTimeout = window.setTimeout(showNotification, 3000);

    return () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);
    };
  }, [pendingSuccessMessage]);

  // Hilangkan notifikasi sukses otomatis setelah 3 detik.
  useEffect(() => {
    if (!successMessage) return;

    const timeout = window.setTimeout(() => {
      setSuccessMessage("");
    }, 3000);

    return () => window.clearTimeout(timeout);
  }, [successMessage]);

  // LOAD PROJECT DATA
  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      setError("");

      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (cancelled) return;

        if (userError || !user) {
          router.replace("/login");
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("users")
          .select("id, role")
          .eq("id", user.id)
          .single();

        if (cancelled) return;

        if (profileError || !profile) {
          router.replace("/dashboard");
          return;
        }

        const role = String(profile.role || "").trim();

        if (!["Admin", "Project Manager"].includes(role)) {
          router.replace("/dashboard");
          return;
        }

        const [
          projectResult,
          clientsResult,
          managersResult,
          staffResult,
          statusesResult,
          membersResult,
        ] = await Promise.all([
          supabase
            .from("projects")
            .select(
              "client_id, project_name, project_type, description, pic_id, pic, start_date, deadline, status_id, status_manual, progress, public_token, public_visibility",
            )
            .eq("id", projectId)
            .single(),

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

          supabase
            .from("project_statuses")
            .select("id, name")
            .order("sort_order"),

          supabase
            .from("project_members")
            .select("user_id, created_at")
            .eq("project_id", projectId)
            .order("created_at", { ascending: true }),
        ]);

        if (cancelled) return;

        if (projectResult.error) throw new Error(projectResult.error.message);
        if (clientsResult.error) throw new Error(clientsResult.error.message);
        if (managersResult.error) throw new Error(managersResult.error.message);
        if (staffResult.error) throw new Error(staffResult.error.message);
        if (statusesResult.error) throw new Error(statusesResult.error.message);
        if (membersResult.error) throw new Error(membersResult.error.message);

        const project = projectResult.data as Project;

        // PM hanya boleh mengedit proyek yang pic_id-nya adalah dirinya.
        if (role === "Project Manager" && project.pic_id !== user.id) {
          router.replace("/dashboard/projects");
          return;
        }

        setUserRole(role);

        setClients(clientsResult.data || []);
        setProjectManagers(managersResult.data || []);
        setStaffUsers(staffResult.data || []);
        setStatuses(statusesResult.data || []);

        setClientId(String(project.client_id || ""));
        setProjectName(project.project_name || "");
        setProjectType(project.project_type || "");
        setDescription(project.description || "");
        setPicId(project.pic_id || "");
        // Urutan anggota mengikuti waktu pertama kali ditambahkan ke proyek.
        const loadedStaffIds = (membersResult.data || []).map(
          (member) => member.user_id,
        );

        setSelectedStaffIds(loadedStaffIds);
        setStartDate(project.start_date || "");
        setDeadline(project.deadline || "");
        setStatusId(project.status_id == null ? "" : String(project.status_id));
        setStatusManual(project.status_manual ?? false);
        setPublicToken(project.public_token || "");
        setPublicVisibility(project.public_visibility ?? true);
        setInitialValues({
          clientId: String(project.client_id || ""),
          projectName: project.project_name || "",
          projectType: project.project_type || "",
          description: project.description || "",
          picId: project.pic_id || "",
          selectedStaffIds: [...loadedStaffIds],
          startDate: project.start_date || "",
          deadline: project.deadline || "",
          statusId: project.status_id == null ? "" : String(project.status_id),
          statusManual: project.status_manual ?? false,
          publicVisibility: project.public_visibility ?? true,
        });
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

    if (!projectId || projectId === "undefined") {
      setError("ID proyek tidak valid.");
      setLoading(false);
    } else {
      loadData();
    }

    return () => {
      cancelled = true;
    };
  }, [projectId, router, supabase]);

  // Anggota yang sudah tergabung ditampilkan sesuai urutan penambahannya.
  // Staff yang baru dipilih akan berada di posisi paling bawah.
  const orderedStaffUsers = [
    ...selectedStaffIds
      .map((id) => staffUsers.find((staff) => staff.id === id))
      .filter((staff): staff is User => Boolean(staff)),
    ...staffUsers.filter((staff) => !selectedStaffIds.includes(staff.id)),
  ];

  const hasChanges =
    initialValues !== null &&
    (clientId !== initialValues.clientId ||
      projectName !== initialValues.projectName ||
      projectType !== initialValues.projectType ||
      description !== initialValues.description ||
      (userRole === "Admin" && picId !== initialValues.picId) ||
      JSON.stringify([...selectedStaffIds].sort()) !==
        JSON.stringify(initialValues.selectedStaffIds) ||
      startDate !== initialValues.startDate ||
      deadline !== initialValues.deadline ||
      statusId !== initialValues.statusId ||
      publicVisibility !== initialValues.publicVisibility);

  // UPDATE PROJECT
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading || saving) return;

    setSaving(true);
    setError("");

    try {
      if (!clientId) throw new Error("Silakan pilih klien.");
      if (!projectName.trim()) throw new Error("Nama proyek wajib diisi.");
      if (!statusId) throw new Error("Silakan pilih status proyek.");

      if (!statuses.some((status) => String(status.id) === statusId)) {
        throw new Error("Status proyek tidak valid.");
      }

      if (startDate && deadline && deadline < startDate) {
        throw new Error("Tenggat waktu tidak boleh sebelum tanggal mulai.");
      }

      if (
        selectedStaffIds.some(
          (id) => !staffUsers.some((staff) => staff.id === id),
        )
      ) {
        throw new Error("Staff yang dipilih tidak valid.");
      }

      // Admin dapat mengubah data proyek. PM hanya mengelola anggota Staff
      // pada proyek yang menjadi tanggung jawabnya.
      if (userRole === "Admin") {
        if (!picId) {
          throw new Error("Silakan pilih Project Manager.");
        }

        if (!projectManagers.some((manager) => manager.id === picId)) {
          throw new Error("Project Manager yang dipilih tidak valid.");
        }

        if (!clientId) throw new Error("Silakan pilih klien.");
        if (!projectName.trim()) throw new Error("Nama proyek wajib diisi.");
        if (!statusId) throw new Error("Silakan pilih status proyek.");

        if (!statuses.some((status) => String(status.id) === statusId)) {
          throw new Error("Status proyek tidak valid.");
        }

        if (startDate && deadline && deadline < startDate) {
          throw new Error("Tenggat waktu tidak boleh sebelum tanggal mulai.");
        }

        const { data, error: updateError } = await supabase
          .from("projects")
          .update({
            client_id: clientId,
            project_name: projectName.trim(),
            project_type: projectType || null,
            description: description.trim() || null,
            pic_id: picId,
            // Penugasan Staff proyek sekarang sepenuhnya menggunakan project_members.
            pic: null,
            start_date: startDate || null,
            deadline: deadline || null,
            status_id: Number(statusId),
            // Status selain Berjalan dipertahankan secara manual.
            // Memilih Berjalan mengaktifkan kembali otomatisasi berdasarkan task.
            status_manual:
              statusId !== initialValues?.statusId
                ? statusId !== "2"
                : statusManual,
            public_visibility: publicVisibility,
            updated_at: new Date().toISOString(),
          })
          .eq("id", projectId)
          .select("id")
          .maybeSingle();

        if (updateError) throw new Error(updateError.message);

        if (!data) {
          throw new Error(
            "Proyek tidak ditemukan atau Anda tidak memiliki izin untuk mengubahnya.",
          );
        }
      }

      // Sinkronkan keanggotaan untuk Admin maupun PM.
      // Tambahkan anggota baru terlebih dahulu agar anggota lama tidak hilang
      // jika proses penambahan gagal.
      const previousStaffIds = initialValues?.selectedStaffIds ?? [];
      const staffIdsToAdd = selectedStaffIds.filter(
        (id) => !previousStaffIds.includes(id),
      );
      const staffIdsToRemove = previousStaffIds.filter(
        (id) => !selectedStaffIds.includes(id),
      );

      if (staffIdsToAdd.length > 0) {
        const { error: insertMembersError } = await supabase
          .from("project_members")
          .insert(
            staffIdsToAdd.map((staffId) => ({
              project_id: projectId,
              user_id: staffId,
            })),
          );

        if (insertMembersError) {
          throw new Error(
            `Gagal menambahkan anggota Staff: ${insertMembersError.message}`,
          );
        }
      }

      if (staffIdsToRemove.length > 0) {
        const { error: deleteMembersError } = await supabase
          .from("project_members")
          .delete()
          .eq("project_id", projectId)
          .in("user_id", staffIdsToRemove);

        if (deleteMembersError) {
          throw new Error(
            `Gagal menghapus anggota Staff: ${deleteMembersError.message}`,
          );
        }
      }

      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      router.push("/dashboard/projects?updated=1");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memperbarui proyek.",
      );
      setSaving(false);
    }
  }

  // REGENERATE PUBLIC TOKEN
  function openRegenerateConfirm() {
    if (regenerating || saving) return;

    setError("");
    setShowRegenerateConfirm(true);
  }

  async function handleRegenerateToken() {
    if (regenerating || saving) return;

    setRegenerating(true);
    setError("");

    try {
      const newToken = crypto.randomUUID().replaceAll("-", "");

      const { data, error: updateError } = await supabase
        .from("projects")
        .update({
          public_token: newToken,
          updated_at: new Date().toISOString(),
        })
        .eq("id", projectId)
        .select("id")
        .maybeSingle();

      if (updateError) throw new Error(updateError.message);

      if (!data) {
        throw new Error(
          "Token tidak dapat diperbarui. Periksa izin akses proyek.",
        );
      }

      setPublicToken(newToken);

      // Token publik merupakan bagian dari data proyek.
      void queryClient.invalidateQueries({ queryKey: ["projects"] });

      try {
        const { error: logError } = await createActivityLog({
          action: "REGENERATE_PROJECT_TOKEN",
          description: `Membuat ulang public token project "${projectName}".`,
          projectId,
          metadata: {
            project_name: projectName,
          },
        });

        if (logError) {
          console.error("Gagal mencatat aktivitas pembuatan token:", logError);
        }
      } catch (logError) {
        console.error("Gagal mencatat aktivitas pembuatan token:", logError);
      }

      setShowRegenerateConfirm(false);
      setPendingSuccessMessage("Token publik berhasil dibuat ulang.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat membuat ulang token publik.",
      );
    } finally {
      setRegenerating(false);
    }
  }

  function getPublicLink() {
    if (!publicToken) return "";

    if (typeof window === "undefined") {
      return `/project/${publicToken}`;
    }

    return `${window.location.origin}/project/${publicToken}`;
  }

  async function handleCopyLink() {
    const link = getPublicLink();

    if (!link) {
      setError("Token publik belum tersedia.");
      return;
    }

    try {
      await navigator.clipboard.writeText(link);
      setError("");
      setPendingSuccessMessage("Tautan publik berhasil disalin.");
    } catch {
      setError("Gagal menyalin tautan publik.");
    }
  }

  function handleOpenLink() {
    const link = getPublicLink();

    if (!link) {
      window.alert("Token publik belum tersedia.");
      return;
    }

    window.open(link, "_blank", "noopener,noreferrer");
  }

  return (
    <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
      <BackLink />

      {successMessage && (
        <div
          role="status"
          className="mb-5 max-w-4xl rounded-xl border border-[#D9EAB5] bg-[#F1FFCC] px-4 py-3 text-sm font-medium text-[#1f1e30]"
        >
          <span>{successMessage}</span>
        </div>
      )}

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
            disabled={loading || saving || userRole === "Project Manager" || clients.length === 0}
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
            disabled={loading || saving || userRole === "Project Manager"}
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
            disabled={loading || saving || userRole === "Project Manager"}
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
            disabled={loading || saving || userRole === "Project Manager"}
          />
        </div>

        {/* PROJECT MANAGER - hanya untuk Admin */}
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
            <p className="text-xs text-[#999999]">
              Project Manager yang bertanggung jawab mengelola dan mengawasi
              pelaksanaan proyek ini.
            </p>
          </div>
        )}

        {/* ANGGOTA STAFF - dikelola Admin dan PM */}
        {["Admin", "Project Manager"].includes(userRole) && (
          <div className={fieldClass}>
            <label className={TEXT.label}>Anggota Staff</label>
            <div className="rounded-xl border border-[#EEEEEE] bg-white p-4">
              {staffUsers.length === 0 ? (
                <p className="text-sm text-[#999999]">
                  Belum ada Staff yang tersedia.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {orderedStaffUsers.map((staff) => {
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
              PM dapat memilih satu Staff dari daftar anggota ini.
            </p>
          </div>
        )}

        {/* TANGGAL */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor="startDate" className={TEXT.label}>
              Tanggal Mulai
            </label>
            <input
              id="startDate"
              type="date"
              value={startDate}
              onClick={(e) => {
                if (!saving && "showPicker" in e.currentTarget) {
                  try {
                    e.currentTarget.showPicker();
                  } catch {
                    // Browser akan menggunakan date picker bawaannya.
                  }
                }
              }}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (deadline && e.target.value && deadline < e.target.value) {
                  setDeadline("");
                }
              }}
              disabled={loading || saving || userRole === "Project Manager"}
              className={dateInputClass}
            />
          </div>

          <div className={fieldClass}>
            <label htmlFor="deadline" className={TEXT.label}>
              Tenggat Waktu
            </label>
            <input
              id="deadline"
              type="date"
              value={deadline}
              min={startDate || undefined}
              onClick={(e) => {
                if (!saving && "showPicker" in e.currentTarget) {
                  try {
                    e.currentTarget.showPicker();
                  } catch {
                    // Browser akan menggunakan date picker bawaannya.
                  }
                }
              }}
              onChange={(e) => setDeadline(e.target.value)}
              disabled={loading || saving || userRole === "Project Manager"}
              className={dateInputClass}
            />
          </div>
        </div>

        {/* STATUS PROYEK */}
        <div className={fieldClass}>
          <label htmlFor="status" className={TEXT.label}>
            Status Proyek <span className="text-red-500">*</span>
          </label>
          <CustomSelect
            id="status"
            value={statusId}
            onChange={(e) => setStatusId(e.target.value)}
            required
            disabled={loading || saving || userRole === "Project Manager" || statuses.length === 0}
          >
            <option value="" disabled hidden>
              Pilih status proyek
            </option>
            {statuses.map((status) => (
              <option key={status.id} value={status.id}>
                {status.name}
              </option>
            ))}
          </CustomSelect>
          <p className="text-xs leading-5 text-[#999999]">
            Pilih status yang menggambarkan kondisi proyek saat ini.
          </p>
        </div>

        {/* TAUTAN PEMANTAUAN KLIEN */}
        <section className="overflow-hidden rounded-2xl border border-[#EEEEEE] bg-white shadow-[0_2px_10px_rgba(31,30,48,0.04)]">
          <div className="border-b border-[#EEEEEE] px-5 py-5 sm:px-6">
            <h2 className="text-lg font-semibold text-[#1f1e30]">
              Tautan Pemantauan Klien
            </h2>
            <p className="mt-1 text-sm leading-6 text-[#777777]">
              Kelola akses klien untuk memantau informasi proyek melalui tautan
              publik tanpa perlu login.
            </p>
          </div>

          <div className="space-y-5 p-5 sm:p-6">
            <div className="flex items-start gap-3 rounded-xl border border-[#EEEEEE] bg-[#f7f7f5] p-4">
              <input
                id="publicVisibility"
                type="checkbox"
                checked={publicVisibility}
                onChange={(e) => setPublicVisibility(e.target.checked)}
                disabled={loading || saving || userRole === "Project Manager"}
                className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[#B7FE1A] disabled:cursor-not-allowed"
              />
              <div>
                <label
                  htmlFor="publicVisibility"
                  className="cursor-pointer text-sm font-medium text-[#1f1e30]"
                >
                  Tampilkan kepada Klien
                </label>
                <p className="mt-1 text-sm leading-6 text-[#777777]">
                  Aktifkan untuk mengizinkan klien memantau proyek melalui
                  halaman publik proyek.
                </p>
              </div>
            </div>

            <div className="h-px bg-[#EEEEEE]" />

            {publicToken ? (
              <div className="space-y-4">
                <div className={fieldClass}>
                  <label htmlFor="publicLink" className={TEXT.label}>
                    Tautan Publik
                  </label>
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <input
                      id="publicLink"
                      value={getPublicLink()}
                      readOnly
                      className={`${TEXT.input} min-w-0 flex-1 text-[#777777]`}
                    />
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex h-[54px] shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#B7FE1A] px-5 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12]"
                    >
                      Salin Tautan
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <button
                    type="button"
                    onClick={handleOpenLink}
                    disabled={!publicVisibility}
                    className="inline-flex h-11 cursor-pointer items-center justify-center rounded-xl bg-[#1f1e30] px-4 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Buka Halaman Publik
                  </button>

                  <button
                    type="button"
                    onClick={openRegenerateConfirm}
                    disabled={loading || regenerating || saving || userRole === "Project Manager"}
                    className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-red-500 bg-red-50 px-3 py-1.5 text-sm font-normal text-red-500 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {regenerating ? "Membuat Ulang..." : "Buat Ulang Token"}
                  </button>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-[#EEEEEE] bg-[#f7f7f5] p-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#fce2d3] text-[#1f1e30]">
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
                      <path d="M12 9v4" />
                      <path d="M12 17h.01" />
                      <path d="M10.3 3.9 2.6 17.2a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1f1e30]">
                      Keamanan Tautan
                    </p>
                    <p className="mt-1 text-sm leading-6 text-[#777777]">
                      Membuat ulang token akan langsung menonaktifkan tautan
                      publik lama. Bagikan tautan baru kepada klien setelah
                      proses selesai.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#EEEEEE] bg-[#f7f7f5] p-4">
                <p className="text-sm leading-6 text-[#777777]">
                  Proyek ini belum memiliki token publik. Buat token untuk
                  menghasilkan tautan pemantauan klien.
                </p>
                <button
                  type="button"
                  onClick={openRegenerateConfirm}
                  disabled={loading || regenerating || saving || userRole === "Project Manager"}
                  className={`${TEXT.primaryButton} mt-4`}
                >
                  {regenerating ? "Membuat Tautan..." : "Buat Tautan Publik"}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* TOMBOL AKSI */}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => router.push("/dashboard/projects")}
            disabled={loading || saving}
            className={TEXT.secondaryButton}
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={
              loading ||
              saving ||
              clients.length === 0 ||
              statuses.length === 0 ||
              (userRole === "Admin" && !picId) ||
              !hasChanges
            }
            className={TEXT.primaryButton}
          >
            {saving ? "Menyimpan..." : "Simpan"}
          </button>
        </div>
      </form>

      {/* POPUP KONFIRMASI BUAT ULANG TOKEN */}
      {showRegenerateConfirm && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4 py-6 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !regenerating) {
              setShowRegenerateConfirm(false);
              setError("");
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="regenerate-title"
            aria-describedby="regenerate-description"
            className="w-full max-w-sm rounded-2xl border border-[#EEEEEE] bg-white p-6 shadow-[0_20px_60px_rgba(0,0,0,0.18)]"
          >
            {/* IKON */}
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fce2d3]">
              <span
                className="material-symbols-outlined"
                aria-hidden="true"
                style={{
                  fontSize: "28px",
                  fontWeight: 400,
                  fontStyle: "normal",
                  lineHeight: 1,
                  letterSpacing: "normal",
                  textTransform: "none",
                  whiteSpace: "nowrap",
                  wordWrap: "normal",
                  direction: "ltr",
                  fontFeatureSettings: '"liga"',
                  WebkitFontSmoothing: "antialiased",
                }}
              >
                key
              </span>
            </div>

            {/* JUDUL DAN DESKRIPSI */}
            <div className="mt-5 text-center">
              <h2
                id="regenerate-title"
                className="text-lg font-semibold text-[#1f1e30]"
              >
                Buat Ulang Token Publik?
              </h2>

              <p
                id="regenerate-description"
                className="mx-auto mt-2 max-w-[300px] text-center text-sm leading-6 text-[#777777] [text-wrap:balance]"
              >
                Token publik lama akan langsung tidak berlaku. Klien harus
                menggunakan tautan baru untuk mengakses halaman pemantauan
                proyek.
              </p>

              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-left text-xs text-red-600"
                >
                  {error}
                </p>
              )}
            </div>

            {/* TOMBOL */}
            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setShowRegenerateConfirm(false);
                  setError("");
                }}
                disabled={regenerating}
                className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center rounded-xl bg-[#1f1e30] px-4 text-sm font-[500] [font-family:inherit] text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={handleRegenerateToken}
                disabled={regenerating}
                className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center rounded-xl bg-[#B7FE1A] px-4 text-sm font-[600] [font-family:inherit] text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {regenerating ? "Membuat Ulang..." : "Buat Ulang"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
