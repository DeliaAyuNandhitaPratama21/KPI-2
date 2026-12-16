"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "../../../lib/supabase/client";
import { createActivityLog } from "../../../lib/activity-log";

type FileRecord = {
  id: string;
  project_id: string;
  uploaded_by: string;
  task_id: string | null;
  file_name: string;
  storage_path: string;
  mime_type: string | null;
  file_size: number | null;
  client_visible: boolean;
  created_at: string;
  projects:
    | {
        project_name: string;
        is_archived: boolean;
      }
    | {
        project_name: string;
        is_archived: boolean;
      }[]
    | null;
  tasks: { title: string | null } | { title: string | null }[] | null;
  uploader:
    | { name: string | null; role: string | null }
    | { name: string | null; role: string | null }[]
    | null;
};

const TEXT = {
  sectionTitle: "text-lg font-semibold text-[#1f1e30]",
  subtitle: "mt-1 text-sm text-[#777777]",
  primary: "text-sm font-medium text-[#1f1e30]",
  secondary: "text-sm text-[#555563]",

  action:
    "inline-flex items-center justify-center rounded-lg border border-[#EEEEEE] bg-white px-3 py-2 text-xs font-medium text-[#555563] transition-colors hover:bg-[#f7f7f5] hover:text-[#1f1e30] disabled:cursor-not-allowed disabled:opacity-50",

  card: "overflow-hidden rounded-2xl border border-[#EEEEEE] bg-white shadow-[0_2px_10px_rgba(31,30,48,0.04)]",
};

const editButtonClass =
  "inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#65A30D] bg-[#f1ffcc] px-3 py-1.5 text-sm font-normal text-[#65A30D] transition-colors hover:bg-[#e7f7b8]";

const downloadButtonClass =
  "inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#D97706] bg-[#feefd2] px-3 py-1.5 text-sm font-normal text-[#D97706] transition-colors hover:bg-[#f9e4bd] disabled:cursor-not-allowed disabled:opacity-50";

const deleteButtonClass =
  "inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#DC2626] bg-[#fce2d3] px-3 py-1.5 text-sm font-normal text-[#DC2626] transition-colors hover:bg-[#f7d3c1] disabled:cursor-not-allowed disabled:opacity-50";

const updateDateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function formatDate(date: string) {
  return updateDateFormatter.format(new Date(date));
}

type FilesClientProps = {
  initialRole: string;
  userId: string;
};

export default function FilesClient({ initialRole, userId }: FilesClientProps) {
  const [supabase] = useState(() => createClient());
  const queryClient = useQueryClient();
  const role = initialRole;
  const currentUserId = userId;

  const filesQueryKey = useMemo(
    () => ["files", userId, initialRole] as const,
    [userId, initialRole],
  );
  const filesQuery = useQuery({
    queryKey: filesQueryKey,
    queryFn: () => loadFiles(initialRole, userId),
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const files = filesQuery.data ?? [];
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [expandedProjectIds, setExpandedProjectIds] = useState<string[]>([]);

  // Terapkan pencarian setelah pengguna berhenti mengetik selama 500 ms.
  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 500);

    return () => clearTimeout(timeout);
  }, [searchInput]);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FileRecord | null>(null);
  const [visibilityTarget, setVisibilityTarget] = useState<FileRecord | null>(
    null,
  );
  const [visibilityError, setVisibilityError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [updatingVisibilityId, setUpdatingVisibilityId] = useState<
    string | null
  >(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pendingDeleteSuccess, setPendingDeleteSuccess] = useState("");
  const [expandAllAfterAction, setExpandAllAfterAction] = useState(false);

  useEffect(() => {
    if (!success) return;

    const timeout = setTimeout(() => setSuccess(""), 3000);
    return () => clearTimeout(timeout);
  }, [success]);

  // NOTIFIKASI SETELAH UNGGAH ATAU EDIT DARI HALAMAN LAIN
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const successType = params.get("success");

    if (successType === "uploaded" || successType === "updated") {
      // Upload/edit dilakukan di halaman terpisah. Invalidasi cache agar
      // data terbaru diambil di latar belakang, sementara cache lama tetap tampil.
      void queryClient.invalidateQueries({ queryKey: filesQueryKey });
    }

    if (successType === "uploaded") {
      setActionSuccess("File berhasil diunggah.");
    } else if (successType === "updated") {
      setActionSuccess("File berhasil diperbarui.");
    }
  }, [queryClient, filesQueryKey, userId, initialRole]);

  // Tampilkan notifikasi setelah scroll ke atas selesai.
  useEffect(() => {
    if (!pendingDeleteSuccess) return;

    let finished = false;
    let fallbackTimeout: number | undefined;

    const showNotification = () => {
      if (finished) return;
      finished = true;

      if (fallbackTimeout !== undefined) {
        window.clearTimeout(fallbackTimeout);
      }
      window.removeEventListener("scrollend", showNotification);
      setSuccess(pendingDeleteSuccess);
      setPendingDeleteSuccess("");
    };

    // Jika halaman sudah berada di paling atas, tidak perlu menunggu scroll.
    if (window.scrollY <= 0) {
      showNotification();
      return;
    }

    window.addEventListener("scrollend", showNotification, { once: true });
    window.scrollTo({ top: 0, behavior: "smooth" });

    // Fallback untuk browser yang belum mendukung event scrollend.
    fallbackTimeout = window.setTimeout(showNotification, 3000);

    return () => {
      if (fallbackTimeout !== undefined) {
        window.clearTimeout(fallbackTimeout);
      }
      window.removeEventListener("scrollend", showNotification);
    };
  }, [pendingDeleteSuccess]);
  // Ambil data file. Hasilnya dikelola dan disimpan oleh React Query.
  // Staff hanya melihat file yang terhubung dengan tugas yang ditugaskan kepadanya.
  async function loadFiles(
    currentRole: string,
    currentUserId: string,
  ): Promise<FileRecord[]> {
    let assignedTaskIds: string[] = [];

    if (currentRole === "Staff") {
      const { data: assignedTasks, error: tasksError } = await supabase
        .from("tasks")
        .select("id")
        .eq("assigned_to", currentUserId);

      if (tasksError) {
        throw new Error(`Gagal memuat tugas Staff: ${tasksError.message}`);
      }

      assignedTaskIds = (assignedTasks || []).map((task) => String(task.id));

      if (assignedTaskIds.length === 0) {
        return [];
      }
    }

    // Admin dan PM memakai inner join agar file dari proyek arsip tidak ikut.
    // Staff tetap memakai relasi biasa dan mengikuti pembatasan RLS yang ada.
    const projectRelation =
      currentRole === "Staff" ? "projects" : "projects!inner";

    let query = supabase.from("files").select(
      `
      id,
      project_id,
      uploaded_by,
      task_id,
      file_name,
      storage_path,
      mime_type,
      file_size,
      client_visible,
      created_at,
      ${projectRelation} (
        project_name,
        is_archived
      ),
      tasks!files_task_id_fkey (
        title
      ),
      uploader:users!files_uploaded_by_fkey (
        name,
        role
      )
    `,
    );

    if (currentRole === "Staff") {
      // Staff mengambil file Task miliknya dan file umum.
      // RLS membatasi file umum hanya pada proyek terkait.
      query = query.or(
        `task_id.in.(${assignedTaskIds.join(",")}),task_id.is.null`,
      );
    } else {
      // Admin dan PM hanya melihat file dari proyek aktif.
      query = query.eq("projects.is_archived", false);
    }

    const { data, error } = await query.order("created_at", {
      ascending: false,
    });

    if (error) {
      throw new Error(`Gagal memuat daftar file: ${error.message}`);
    }

    return (data || []) as unknown as FileRecord[];
  }

  // FORMAT SIZE
  function formatSize(size: number | null) {
    if (size === null || size === undefined) return "-";

    if (size < 1024) {
      return `${size} B`;
    }

    if (size < 1024 * 1024) {
      return `${(size / 1024).toFixed(1)} KB`;
    }

    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  // GET PROJECT
  function getProject(projects: FileRecord["projects"]) {
    if (Array.isArray(projects)) {
      return projects[0] || null;
    }

    return projects;
  }

  // GET TASK
  function getTask(tasks: FileRecord["tasks"]) {
    if (Array.isArray(tasks)) {
      return tasks[0] || null;
    }

    return tasks;
  }

  // GET UPLOADER
  function getUploader(uploader: FileRecord["uploader"]) {
    if (Array.isArray(uploader)) {
      return uploader[0] || null;
    }

    return uploader;
  }

  // Admin dapat mengelola semua file.
  // PM hanya dapat mengelola file non-Admin pada proyek yang dapat diaksesnya.
  // Jika informasi uploader tidak tersedia, akses PM ditolak (fail-safe).
  function canManageFile(file: FileRecord) {
    if (role === "Admin") return true;

    if (role === "Project Manager") {
      const uploader = getUploader(file.uploader);
      return Boolean(uploader?.role && uploader.role !== "Admin");
    }

    return false;
  }

  // Staff tetap hanya dapat mengedit/menghapus file yang diunggah sendiri.
  function canEditFile(file: FileRecord) {
    return (
      canManageFile(file) ||
      (role === "Staff" && file.uploaded_by === currentUserId)
    );
  }

  function canDeleteFile(file: FileRecord) {
    return (
      canManageFile(file) ||
      (role === "Staff" && file.uploaded_by === currentUserId)
    );
  }

  // FILTER FILE BERDASARKAN NAMA FILE, TIPE, PROYEK, DAN TUGAS.
  const keyword = debouncedSearch.trim().toLowerCase();

  const filteredFiles = useMemo(
    () =>
      files.filter((file) => {
        const project = getProject(file.projects);
        const task = getTask(file.tasks);

        if (!keyword) return true;

        return (
          file.file_name.toLowerCase().includes(keyword) ||
          (file.mime_type || "").toLowerCase().includes(keyword) ||
          (project?.project_name || "").toLowerCase().includes(keyword) ||
          (task?.title || "").toLowerCase().includes(keyword)
        );
      }),
    [files, keyword],
  );

  // Kelompokkan file berdasarkan proyek untuk tampilan dropdown.
  const projectGroups = useMemo(
    () =>
      Array.from(
        filteredFiles.reduce((groups, file) => {
          const project = getProject(file.projects);
          const existing = groups.get(file.project_id);

          if (existing) {
            existing.files.push(file);
          } else {
            groups.set(file.project_id, {
              projectId: file.project_id,
              projectName:
                role === "Staff"
                  ? "Proyek terkait tugas"
                  : project?.project_name || "Proyek tanpa nama",
              files: [file],
            });
          }

          return groups;
        }, new Map<string, { projectId: string; projectName: string; files: FileRecord[] }>()),
      )
        .map(([, group]) => group)
        .sort((a, b) => a.projectName.localeCompare(b.projectName, "id")),
    [filteredFiles, role],
  );

  // Membuka dropdown secara terpisah dari proses scroll/notifikasi.
  // Flag tetap tersimpan sampai daftar grup proyek selesai tersedia.
  const projectGroupIdsKey = useMemo(
    () => projectGroups.map((project) => String(project.projectId)).join("|"),
    [projectGroups],
  );

  function setActionSuccess(message: string) {
    setExpandAllAfterAction(true);
    setPendingDeleteSuccess(message);
  }

  useEffect(() => {
    if (!expandAllAfterAction || !projectGroupIdsKey) return;
    setExpandedProjectIds(projectGroups.map((project) => project.projectId));
    setExpandAllAfterAction(false);
  }, [expandAllAfterAction, projectGroupIdsKey]);

  function toggleProject(projectId: string) {
    setExpandedProjectIds((current) =>
      current.includes(projectId)
        ? current.filter((id) => id !== projectId)
        : [...current, projectId],
    );
  }

  function ChevronIcon() {
    return (
      <svg
        className="h-6 w-6"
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

  // DOWNLOAD FILE
  async function handleDownload(file: FileRecord) {
    if (downloadingId || deletingId === file.id) return;

    setDownloadingId(file.id);
    setError("");
    setSuccess("");

    try {
      const { data, error: downloadError } = await supabase.storage
        .from("project-files")
        .createSignedUrl(file.storage_path, 60, {
          download: file.file_name,
        });

      if (downloadError || !data?.signedUrl) {
        throw new Error(
          downloadError?.message || "Gagal membuat tautan unduhan.",
        );
      }

      // Scroll ke atas terlebih dahulu, lalu tampilkan notifikasi unduhan.
      setActionSuccess("Unduhan file berhasil dimulai.");

      // Trigger unduhan tanpa navigasi/reload halaman, agar dropdown proyek
      // tetap terbuka setelah aksi download.
      const downloadLink = document.createElement("a");
      downloadLink.href = data.signedUrl;
      downloadLink.download = file.file_name;
      downloadLink.style.display = "none";
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengunduh file.",
      );
    } finally {
      setDownloadingId(null);
    }
  }

  // BUKA POPUP KONFIRMASI VISIBILITAS FILE
  function handleToggleVisibility(file: FileRecord) {
    if (updatingVisibilityId !== null) return;

    if (!canManageFile(file)) {
      setVisibilityError(
        "Kamu tidak memiliki izin untuk mengubah visibilitas file ini.",
      );
      return;
    }

    setVisibilityError("");
    setVisibilityTarget(file);
  }

  // KONFIRMASI UBAH VISIBILITAS FILE
  async function confirmVisibilityChange() {
    if (!visibilityTarget || updatingVisibilityId !== null) return;

    const file = visibilityTarget;

    if (!canManageFile(file)) {
      setVisibilityError(
        "Project Manager tidak dapat mengubah visibilitas file yang diunggah Admin.",
      );
      return;
    }
    const newVisibility = !file.client_visible;

    setUpdatingVisibilityId(file.id);
    setVisibilityError("");
    setError("");
    setSuccess("");

    try {
      // UPDATE DATABASE
      const { data: updatedFile, error: updateError } = await supabase
        .from("files")
        .update({
          client_visible: newVisibility,
        })
        .eq("id", file.id)
        .select("id")
        .maybeSingle();

      if (updateError) {
        throw new Error(
          `Gagal mengubah visibilitas file: ${updateError.message}`,
        );
      }

      if (!updatedFile) {
        throw new Error(
          "Visibilitas file tidak berubah. Kamu mungkin tidak memiliki izin.",
        );
      }

      // ACTIVITY LOG (best-effort; kegagalan log tidak membatalkan update file)
      try {
        const { error: logError } = await createActivityLog({
          action: "UPDATE_FILE_VISIBILITY",
          description: newVisibility
            ? `Menampilkan file "${file.file_name}" kepada klien`
            : `Mengubah visibilitas file "${file.file_name}" menjadi internal`,
          projectId: file.project_id,
          metadata: {
            file_id: file.id,
            file_name: file.file_name,
            previous_visibility: file.client_visible,
            new_visibility: newVisibility,
          },
        });

        if (logError) {
          console.error("Activity log error:", logError);
        }
      } catch (logErr) {
        console.error("Activity log error:", logErr);
      }

      // Perbarui cache React Query tanpa mengambil ulang seluruh daftar file.
      queryClient.setQueryData<FileRecord[]>(filesQueryKey, (current = []) =>
        current.map((item) =>
          item.id === file.id
            ? { ...item, client_visible: newVisibility }
            : item,
        ),
      );

      setVisibilityTarget(null);
      setActionSuccess(
        newVisibility
          ? "File berhasil ditampilkan kepada klien."
          : "File berhasil disembunyikan dari klien.",
      );
    } catch (err) {
      if (err instanceof Error) {
        setVisibilityError(err.message);
      } else {
        setVisibilityError("Terjadi kesalahan saat mengubah visibilitas file.");
      }
    } finally {
      setUpdatingVisibilityId(null);
    }
  }

  // BUKA POPUP KONFIRMASI HAPUS FILE
  function handleDelete(file: FileRecord) {
    if (deletingId) return;

    if (!canDeleteFile(file)) {
      setDeleteError(
        role === "Project Manager"
          ? "Project Manager tidak dapat menghapus file yang diunggah Admin."
          : "Kamu hanya bisa menghapus file yang kamu unggah sendiri.",
      );
      return;
    }

    setDeleteError("");
    setDeleteTarget(file);
  }

  // KONFIRMASI HAPUS FILE
  async function confirmDelete() {
    if (!deleteTarget || deletingId) return;

    // Periksa ulang izin sebelum operasi hapus.
    // PM tidak boleh menghapus file yang diunggah Admin.
    // Staff hanya boleh menghapus file yang diunggah sendiri.
    // RLS pada tabel files dan Storage tetap menjadi pengamanan utama.
    if (!canDeleteFile(deleteTarget)) {
      setDeleteError(
        role === "Project Manager"
          ? "Project Manager tidak dapat menghapus file yang diunggah Admin."
          : "Kamu hanya bisa menghapus file yang kamu unggah sendiri.",
      );
      return;
    }

    const file = deleteTarget;
    setDeletingId(file.id);
    setDeleteError("");
    setError("");
    setSuccess("");

    try {
      // 1. HAPUS RECORD DATABASE TERLEBIH DAHULU.
      // Ini mencegah record file tertinggal jika file Storage sudah terhapus
      // tetapi penghapusan database gagal.
      const { data: deletedFile, error: databaseError } = await supabase
        .from("files")
        .delete()
        .eq("id", file.id)
        .select("id")
        .maybeSingle();

      if (databaseError) {
        throw new Error(`Gagal menghapus data file: ${databaseError.message}`);
      }

      if (!deletedFile) {
        throw new Error(
          "Data file tidak terhapus. Kamu mungkin tidak memiliki izin atau file sudah tidak tersedia.",
        );
      }

      // Database sudah terhapus. Hapus baris dari cache tanpa menunggu Storage.
      queryClient.setQueryData<FileRecord[]>(filesQueryKey, (current = []) =>
        current.filter((item) => item.id !== file.id),
      );
      setDeleteTarget(null);

      // 2. HAPUS FILE FISIK DARI STORAGE.
      const { error: storageError } = await supabase.storage
        .from("project-files")
        .remove([file.storage_path]);

      // 3. ACTIVITY LOG (best-effort).
      try {
        const { error: logError } = await createActivityLog({
          action: "DELETE_FILE",
          description: `Menghapus file "${file.file_name}"`,
          projectId: file.project_id,
          metadata: {
            file_id: file.id,
            file_name: file.file_name,
            storage_path: file.storage_path,
            mime_type: file.mime_type,
            file_size: file.file_size,
            client_visible: file.client_visible,
            storage_cleanup_failed: Boolean(storageError),
          },
        });

        if (logError) {
          console.error("Activity log error:", logError);
        }
      } catch (logErr) {
        console.error("Activity log error:", logErr);
      }

      if (storageError) {
        console.error(
          "Database record sudah dihapus, tetapi Storage cleanup gagal:",
          storageError,
        );

        setActionSuccess(
          "Data file berhasil dihapus dari database, tetapi file fisik gagal dihapus dari Storage. Perlu pembersihan Storage.",
        );
      } else {
        setActionSuccess("File berhasil dihapus.");
      }
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menghapus file.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
      {success && (
        <div
          role="status"
          className="mb-5 rounded-xl border border-[#D9EAB5] bg-[#F1FFCC] px-4 py-3 text-sm font-medium text-[#1f1e30]"
        >
          <span>{success}</span>
        </div>
      )}

      {/* HEADER */}
      <div className="mb-8 mt-2 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        {/* SEARCH */}
        <div className="group flex w-full items-center gap-2 rounded-xl border border-[#EEEEEE] bg-white px-4 py-3 shadow-[0_2px_10px_rgba(31,30,48,0.04)] transition-colors focus-within:border-[#1f1e30] md:max-w-sm">
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="shrink-0 text-[#777777] transition-colors group-focus-within:text-[#1f1e30]"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>

          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari proyek, file, atau tugas..."
            className="w-full min-w-0 bg-transparent text-sm text-[#1f1e30] outline-none placeholder:text-[#999999] [appearance:none] [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
          />

          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput("")}
              aria-label="Hapus pencarian"
              className="flex size-5 shrink-0 cursor-pointer items-center justify-center text-[#777777] transition-colors hover:text-[#1f1e30]"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m18 6-12 12" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* TOMBOL UNGGAH */}
        <Link
          href="/dashboard/files/new"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-4 text-sm font-[500] text-[#1f1e30] transition-colors hover:bg-[#a8ed12] sm:w-[130px]"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 5v14" />
            <path d="M5 12h14" />
          </svg>
          Unggah
        </Link>
      </div>

      {/* ERROR */}
      {error && (
        <div
          role="alert"
          className="mb-6 max-w-full rounded-xl border border-red-200 bg-[#fce2d3] px-5 py-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {filesQuery.isError && (
        <div
          role="alert"
          className="mb-6 max-w-full rounded-xl border border-red-200 bg-[#fce2d3] px-5 py-4 text-sm text-red-700"
        >
          {filesQuery.error instanceof Error
            ? filesQuery.error.message
            : "Gagal memuat data file."}
          <button
            type="button"
            onClick={() => void filesQuery.refetch()}
            className="ml-3 font-semibold underline"
          >
            Coba lagi
          </button>
        </div>
      )}

      {/* FILE LIST */}
      <section className={TEXT.card}>
        {/* SECTION HEADER */}
        <div className="border-b border-[#EEEEEE] px-5 py-5 sm:px-6">
          <h2 className={TEXT.sectionTitle}>Daftar File</h2>

          <p className={TEXT.subtitle}>
            {filesQuery.isPending
              ? "Memuat daftar file..."
              : `${filteredFiles.length} file terdaftar`}
            {!filesQuery.isPending && filesQuery.isFetching
              ? " · Memperbarui..."
              : ""}
          </p>
        </div>

        {filesQuery.isPending ? (
          <div className="flex min-h-[254px] items-center justify-center text-sm text-[#777777]">
            Memuat data file...
          </div>
        ) : filteredFiles.length > 0 ? (
          <div className="space-y-4 p-4">
            {projectGroups.map((project) => {
              const isExpanded = expandedProjectIds.includes(project.projectId);
              return (
                <div
                  key={project.projectId}
                  className="overflow-hidden rounded-2xl border border-[#EEEEEE] bg-white shadow-[0_2px_10px_rgba(31,30,48,0.04)]"
                >
                  <button
                    type="button"
                    onClick={() => toggleProject(project.projectId)}
                    aria-expanded={isExpanded}
                    className="flex w-full flex-col gap-4 p-5 text-left sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-6"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#f1ffcc] text-[#1f1e30]">
                        <FileIcon />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-[#1f1e30]">
                          {project.projectName}
                        </h3>
                        <p className="mt-1 text-sm text-[#777777]">
                          {project.files.length} file
                        </p>
                      </div>
                    </div>
                    <div className="flex w-full items-center justify-end sm:ml-auto sm:w-auto">
                      <span
                        className={`ml-auto shrink-0 text-[#777777] transition-transform ${isExpanded ? "rotate-180" : ""}`}
                      >
                        <ChevronIcon />
                      </span>
                    </div>
                  </button>
                  {isExpanded && (
                    <div className="border-t border-[#EEEEEE]">
                      <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-[#D6D3D1] scrollbar-track-transparent hover:scrollbar-thumb-[#A8A8A8]">
                        <table
                          className={`w-full table-auto border-collapse ${role === "Admin" || role === "Project Manager" ? "min-w-[1100px]" : "min-w-[900px]"}`}
                        >
                          <thead>
                            <tr className="border-b border-[#EEEEEE] bg-[#fafaf9] text-left text-xs font-semibold uppercase tracking-wide text-[#777777]">
                              <th className="whitespace-nowrap px-7 py-4">
                                Nama File
                              </th>
                              {(role === "Admin" ||
                                role === "Project Manager") && (
                                <th className="whitespace-nowrap px-7 py-4">
                                  Diunggah Oleh
                                </th>
                              )}
                              <th className="whitespace-nowrap px-7 py-4">
                                Ukuran
                              </th>
                              <th className="whitespace-nowrap px-7 py-4">
                                Tanggal
                              </th>
                              <th className="whitespace-nowrap px-7 py-4">
                                Visibilitas
                              </th>
                              <th className="whitespace-nowrap px-7 py-4 text-center">
                                Tindakan
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {project.files.map((file) => {
                              const uploader = getUploader(file.uploader);
                              const task = getTask(file.tasks);
                              const canViewUploader =
                                role === "Admin" || role === "Project Manager";
                              // File Admin hanya dapat diunduh oleh PM.
                              const canManage = canManageFile(file);
                              const canEdit = canEditFile(file);
                              const canDelete = canDeleteFile(file);
                              return (
                                <tr
                                  key={file.id}
                                  className="border-b border-[#EEEEEE] last:border-b-0"
                                >
                                  {/* FILE */}
                                  <td className="px-7 py-4 align-middle">
                                    <p className={TEXT.primary}>
                                      <span className="break-all">
                                        {file.file_name}
                                      </span>
                                    </p>

                                    <p className="mt-1 break-all text-xs text-[#777777]">
                                      {task?.title ||
                                        "File tidak terkait tugas"}
                                    </p>
                                  </td>

                                  {/* UPLOADER - ADMIN DAN PM */}
                                  {canViewUploader && (
                                    <td className="px-7 py-4 align-middle">
                                      <div className="flex flex-nowrap items-center gap-x-2">
                                        <span
                                          className={`${TEXT.primary} whitespace-nowrap`}
                                        >
                                          {uploader?.name ||
                                            "Pengguna tidak diketahui"}
                                        </span>
                                        {uploader?.role && (
                                          <span
                                            title={uploader.role}
                                            className={`inline-flex h-6 shrink-0 items-center justify-center rounded-full px-2 leading-none text-[10px] font-medium ${
                                              uploader.role ===
                                              "Project Manager"
                                                ? "bg-[#DCE8F2] text-[#1f1e30]"
                                                : uploader.role === "Staff"
                                                  ? "bg-[#F3D49A] text-[#1f1e30]"
                                                  : "bg-[#F8D2C5] text-[#1f1e30]"
                                            }`}
                                          >
                                            {uploader.role === "Project Manager"
                                              ? "PM"
                                              : uploader.role}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                  )}

                                  {/* SIZE */}
                                  <td className="whitespace-nowrap px-7 py-4 align-middle">
                                    <span className="text-xs text-[#555563]">
                                      {formatSize(file.file_size)}
                                    </span>
                                  </td>

                                  {/* DATE */}
                                  <td className="whitespace-nowrap px-7 py-4 align-middle">
                                    <span className="text-xs text-[#555563]">
                                      {formatDate(file.created_at)}
                                    </span>
                                  </td>

                                  {/* VISIBILITY */}
                                  <td className="px-7 py-4 align-middle">
                                    <div className="flex min-h-full items-center">
                                      {canManage ? (
                                        <VisibilityToggle
                                          checked={file.client_visible}
                                          disabled={
                                            updatingVisibilityId === file.id ||
                                            deletingId === file.id
                                          }
                                          onChange={() =>
                                            handleToggleVisibility(file)
                                          }
                                        />
                                      ) : (
                                        <VisibilityBadge
                                          clientVisible={file.client_visible}
                                        />
                                      )}
                                    </div>
                                  </td>

                                  {/* ACTION */}
                                  <td className="px-7 py-4 align-middle">
                                    <div className="flex items-center justify-start gap-2">
                                      {canEdit && (
                                        <Link
                                          href={`/dashboard/files/${file.id}/edit`}
                                          className={editButtonClass}
                                        >
                                          Edit
                                        </Link>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() => handleDownload(file)}
                                        disabled={
                                          deletingId === file.id ||
                                          updatingVisibilityId === file.id ||
                                          downloadingId === file.id
                                        }
                                        className={downloadButtonClass}
                                      >
                                        {downloadingId === file.id
                                          ? "Mengunduh..."
                                          : "Unduh"}
                                      </button>

                                      {canDelete && (
                                        <button
                                          type="button"
                                          onClick={() => handleDelete(file)}
                                          disabled={
                                            deletingId === file.id ||
                                            updatingVisibilityId === file.id ||
                                            downloadingId === file.id
                                          }
                                          className={deleteButtonClass}
                                        >
                                          {deletingId === file.id
                                            ? "Menghapus..."
                                            : "Hapus"}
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
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          /* EMPTY STATE */
          <div className="flex min-h-[254px] flex-col items-center justify-center px-5 py-13 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#f1ffcc]">
              <FileIcon />
            </div>

            <h3 className="mt-4 text-sm font-semibold text-[#1f1e30]">
              {keyword ? "File Tidak Ditemukan" : "Belum Ada File"}
            </h3>

            <p className="mt-1 text-sm text-[#777777]">
              {keyword
                ? "Tidak ada file yang sesuai dengan pencarian."
                : "Belum ada file yang terdaftar untuk ditampilkan."}
            </p>

            {!keyword && (
              <Link
                href="/dashboard/files/new"
                className="mt-5 inline-flex justify-center whitespace-nowrap text-sm font-medium text-[#65A30D] transition-colors hover:text-[#4D7C0F]"
              >
                Unggah File Pertama
              </Link>
            )}
          </div>
        )}
      </section>

      {/* POPUP KONFIRMASI VISIBILITAS FILE */}
      {visibilityTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6 backdrop-blur-sm"
          onClick={() => {
            if (updatingVisibilityId === null) {
              setVisibilityTarget(null);
              setVisibilityError("");
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="visibility-file-title"
            className="w-full max-w-sm rounded-2xl border border-[#EEEEEE] bg-white p-6 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div
              className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${visibilityTarget.client_visible ? "bg-[#f1ffcc]" : "bg-[#F1FFCC]"} text-[#1f1e30]`}
            >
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
                {visibilityTarget.client_visible
                  ? "visibility_off"
                  : "visibility"}
              </span>
            </div>
            <h2
              id="visibility-file-title"
              className="mt-5 text-center text-lg font-semibold text-[#1f1e30]"
            >
              {visibilityTarget.client_visible
                ? "Sembunyikan File?"
                : "Tampilkan File kepada Klien?"}
            </h2>
            <div className="mx-auto mt-4 w-full max-w-[300px] text-center">
              <p className="text-sm leading-6 text-[#777777] [text-wrap:balance]">
                {visibilityTarget.client_visible
                  ? "File ini tidak akan dapat dilihat klien lagi dan hanya tersedia untuk tim internal."
                  : "Klien dapat melihat file ini melalui halaman proyek publik."}
              </p>
              <div className="mt-3 w-full rounded-xl border border-[#EEEEEE] bg-[#f7f7f5] px-3 py-3">
                <p className="break-all text-sm font-semibold leading-6 text-[#1f1e30]">
                  {visibilityTarget.file_name}
                </p>
              </div>
            </div>
            {visibilityError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
              >
                {visibilityError}
              </div>
            )}
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                disabled={updatingVisibilityId !== null}
                onClick={() => {
                  setVisibilityTarget(null);
                  setVisibilityError("");
                }}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#1f1e30] px-5 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={updatingVisibilityId !== null}
                onClick={confirmVisibilityChange}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-5 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
              >
                {updatingVisibilityId !== null
                  ? "Memproses..."
                  : visibilityTarget.client_visible
                    ? "Sembunyikan"
                    : "Tampilkan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP KONFIRMASI HAPUS FILE */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6 backdrop-blur-sm"
          onClick={() => {
            if (deletingId === null) {
              setDeleteTarget(null);
              setDeleteError("");
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-file-title"
            className="w-full max-w-sm rounded-2xl border border-[#EEEEEE] bg-white p-6 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fce2d3] text-[#1f1e30]">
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
                delete
              </span>
            </div>

            <h2
              id="delete-file-title"
              className="mt-5 text-center text-lg font-semibold text-[#1f1e30]"
            >
              Hapus File?
            </h2>
            <div className="mx-auto mt-4 w-full max-w-[300px] text-center">
              <p className="text-sm leading-6 text-[#777777] [text-wrap:balance]">
                Apakah kamu yakin ingin menghapus file ini?
              </p>

              <div className="mt-3 w-full rounded-xl border border-[#EEEEEE] bg-[#f7f7f5] px-3 py-3">
                <p className="break-all text-sm font-semibold leading-6 text-[#1f1e30]">
                  {deleteTarget.file_name}
                </p>
              </div>

              <p className="mt-3 text-sm leading-6 text-[#777777] [text-wrap:balance]">
                File akan dihapus dari penyimpanan dan database.
              </p>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
              >
                {deleteError}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                disabled={deletingId !== null}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError("");
                }}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#1f1e30] px-5 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingId !== null}
                onClick={confirmDelete}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-5 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
              >
                {deletingId !== null ? "Menghapus..." : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

// TOGGLE VISIBILITAS KLIEN
function VisibilityToggle({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={
        checked ? "Visibilitas klien aktif" : "Visibilitas klien nonaktif"
      }
      disabled={disabled}
      onClick={onChange}
      className="inline-flex items-center gap-2.5 disabled:cursor-wait"
    >
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
          checked ? "bg-[#B7FE1A]" : "bg-[#D4D4D4]"
        } ${disabled ? "opacity-50" : ""}`}
      >
        <span
          className={`absolute h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? "translate-x-[23px]" : "translate-x-[3px]"
          }`}
        />
      </span>

      <span className="text-xs font-medium text-[#555563]">
        {checked ? "Klien" : "Internal"}
      </span>
    </button>
  );
}

// BADGE VISIBILITAS
function VisibilityBadge({ clientVisible }: { clientVisible: boolean }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full px-3 py-1 text-xs font-medium text-[#1f1e30] ${
        clientVisible ? "bg-[#f1ffcc]" : "bg-[#F5F5F4]"
      }`}
    >
      {clientVisible ? "Klien" : "Internal"}
    </span>
  );
}

// IKON FILE
function FileIcon() {
  return (
    <span
      className="material-symbols-outlined inline-flex items-center justify-center"
      aria-hidden="true"
      style={{
        fontSize: "22px",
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
        color: "#1f1e30",
      }}
    >
      folder
    </span>
  );
}
