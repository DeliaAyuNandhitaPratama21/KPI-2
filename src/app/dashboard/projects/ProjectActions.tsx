"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createClient } from "../../../lib/supabase/client";
import { createActivityLog } from "../../../lib/activity-log";

// Toggle visibilitas proyek pada tabel daftar proyek.
export function ProjectVisibilityToggle({
  projectId,
  projectName,
  actorName,
  initialVisibility,
  canManage,
}: {
  projectId: number | string;
  projectName: string;
  actorName: string;
  initialVisibility: boolean;
  canManage: boolean;
}) {
  const [visibility, setVisibility] = useState(initialVisibility);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    setVisibility(initialVisibility);
  }, [initialVisibility]);

  async function handleToggle() {
    if (!canManage || saving) return;
    setConfirmOpen(true);
  }

  async function confirmToggle() {
    if (!canManage || saving) return;

    const nextVisibility = !visibility;
    setSaving(true);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("projects")
        .update({
          public_visibility: nextVisibility,
          updated_at: new Date().toISOString(),
        })
        .eq("id", projectId)
        .select("id")
        .maybeSingle();

      if (error || !data) {
        console.error("Gagal mengubah visibilitas proyek:", error);
        return;
      }

      // Catat perubahan visibilitas setelah update database berhasil.
      // Activity log bersifat best-effort: kegagalan log tidak membatalkan perubahan.
      try {
        const { error: logError } = await createActivityLog({
          action: nextVisibility
            ? "ENABLE_PROJECT_VISIBILITY"
            : "DISABLE_PROJECT_VISIBILITY",
          description: nextVisibility
            ? `Mengaktifkan visibilitas proyek "${projectName}" kepada klien.`
            : `Menonaktifkan visibilitas proyek "${projectName}" dari klien.`,
          projectId: Number(projectId),
          metadata: {
            project_id: projectId,
            project_name: projectName,
            old_public_visibility: visibility,
            new_public_visibility: nextVisibility,
          },
        });

        if (logError) {
          console.error("Gagal mencatat log visibilitas proyek:", logError);
        }
      } catch (logError) {
        console.error("Gagal mencatat log visibilitas proyek:", logError);
      }

      setVisibility(nextVisibility);
      setConfirmOpen(false);
      window.dispatchEvent(
        new CustomEvent("project-action-success", {
          detail: {
            message: `Visibilitas proyek berhasil diubah menjadi ${nextVisibility ? "Klien" : "Internal"}.`,
          },
        }),
      );
    } catch (error) {
      console.error("Gagal mengubah visibilitas proyek:", error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {canManage ? (
        <>
          <button
            type="button"
            role="switch"
            aria-checked={visibility}
            aria-label="Visibilitas proyek ke klien"
            onClick={handleToggle}
            disabled={saving}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed ${
              visibility ? "bg-[#B7FE1A]" : "bg-[#D4D4D4]"
            } ${saving ? "opacity-60" : ""}`}
          >
            <span
              className={`inline-block size-5 rounded-full bg-white shadow-sm transition-transform ${
                visibility ? "translate-x-5" : "translate-x-0.5"
              }`}
            />
          </button>
          <span className="text-xs font-medium text-[#555563]">
            {visibility ? "Klien" : "Internal"}
          </span>
        </>
      ) : (
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${
            visibility
              ? "bg-[#E8F5C8] text-[#1f1e30]"
              : "bg-[#F5F5F4] text-[#777777]"
          }`}
        >
          {visibility ? "Klien" : "Internal"}
        </span>
      )}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4 py-6 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) setConfirmOpen(false);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="project-visibility-title"
            aria-describedby="project-visibility-description"
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f1ffcc] text-[#1f1e30]">
              <span className="material-symbols-outlined text-[30px]">
                {visibility ? "visibility_off" : "visibility"}
              </span>
            </div>
            <div className="mt-5 text-center">
              <h2
                id="project-visibility-title"
                className="text-lg font-semibold text-[#1f1e30]"
              >
                {visibility
                  ? "Sembunyikan Proyek?"
                  : "Tampilkan Proyek kepada Klien?"}
              </h2>
              <p
                id="project-visibility-description"
                className="mx-auto mt-3 w-full max-w-[300px] text-center text-sm leading-6 text-[#777777] [text-wrap:balance]"
              >
                {visibility
                  ? "Proyek tidak akan terlihat pada halaman proyek publik klien."
                  : "Klien dapat melihat proyek ini melalui halaman proyek publik."}
              </p>
            </div>
            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={saving}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-[#1f1e30] px-4 text-sm font-medium text-white transition-colors hover:bg-[#333247] disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmToggle}
                disabled={saving}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-[#B7FE1A] px-4 text-sm font-semibold text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:opacity-60"
              >
                {saving
                  ? "Menyimpan..."
                  : visibility
                    ? "Sembunyikan"
                    : "Tampilkan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type ProjectsSearchProps = {
  search: string;
};

export function ProjectsSearch({ search }: ProjectsSearchProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [searchInput, setSearchInput] = useState(search);

  // Sinkronkan input ketika parameter URL berubah.
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  // Server-side search otomatis dengan debounce 500 ms.
  useEffect(() => {
    const keyword = searchInput.trim();

    if (keyword === search) return;

    const timeout = setTimeout(() => {
      const params = new URLSearchParams();

      if (keyword) {
        params.set("search", keyword);
      }

      const queryString = params.toString();
      const url = queryString ? `${pathname}?${queryString}` : pathname;

      router.replace(url, { scroll: false });
    }, 500);

    return () => clearTimeout(timeout);
  }, [searchInput, search, pathname, router]);

  return (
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
        placeholder="Cari proyek..."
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
  );
}

type ProjectActionsProps = {
  projectId: number | string;
  projectName: string;
  canDelete: boolean;
  canArchive: boolean;
};

type DialogAction = "archive" | "delete" | null;

// Notifikasi aksi proyek ditampilkan oleh halaman daftar proyek.
export function ProjectDeleteNotification({
  initialMessage = "",
}: {
  initialMessage?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pendingNotification, setPendingNotification] = useState(false);
  const [queuedMessage, setQueuedMessage] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (initialMessage) {
      setQueuedMessage(initialMessage);
      setPendingNotification(true);
    }
  }, [initialMessage]);

  // Tampilkan notifikasi setelah proyek berhasil ditambahkan atau diperbarui.
  // Parameter URL dihapus agar notifikasi tidak muncul lagi saat halaman di-refresh.
  useEffect(() => {
    const created = searchParams.get("created") === "1";
    const updated = searchParams.get("updated") === "1";

    if (!created && !updated) return;

    setQueuedMessage(
      created ? "Proyek berhasil ditambahkan." : "Proyek berhasil diperbarui.",
    );
    setPendingNotification(true);

    const params = new URLSearchParams(searchParams.toString());
    params.delete("created");
    params.delete("updated");

    const queryString = params.toString();
    router.replace(queryString ? `${pathname}?${queryString}` : pathname, {
      scroll: false,
    });
  }, [searchParams, pathname, router]);

  useEffect(() => {
    function handleProjectActionSuccess(event: Event) {
      const customEvent = event as CustomEvent<{ message?: string }>;

      setQueuedMessage(customEvent.detail?.message || "Aksi proyek berhasil.");
      setPendingNotification(true);

      // ProjectsClient menangani invalidasi cache React Query melalui event ini.
    }

    window.addEventListener(
      "project-action-success",
      handleProjectActionSuccess,
    );
    window.addEventListener(
      "project-delete-success",
      handleProjectActionSuccess,
    );

    return () => {
      window.removeEventListener(
        "project-action-success",
        handleProjectActionSuccess,
      );
      window.removeEventListener(
        "project-delete-success",
        handleProjectActionSuccess,
      );
    };
  }, [router]);

  useEffect(() => {
    if (!pendingNotification) return;

    let fallbackTimeout: ReturnType<typeof setTimeout> | undefined;

    const showNotification = () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);
      setPendingNotification(false);
      setMessage(queuedMessage || "Proyek berhasil dihapus.");
      setQueuedMessage("");
    };

    // Jika sudah di paling atas, tidak perlu menunggu proses scroll.
    if (window.scrollY <= 0) {
      showNotification();
      return;
    }

    // Notifikasi baru muncul setelah scroll ke atas selesai.
    window.addEventListener("scrollend", showNotification, { once: true });
    window.scrollTo({ top: 0, behavior: "smooth" });

    // Fallback untuk browser yang belum mendukung event scrollend.
    fallbackTimeout = setTimeout(showNotification, 3000);

    return () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);
    };
  }, [pendingNotification, queuedMessage]);

  useEffect(() => {
    if (!message || pendingNotification) return;

    const timeout = window.setTimeout(() => {
      setMessage("");
    }, 3000);

    return () => window.clearTimeout(timeout);
  }, [message, pendingNotification]);

  if (!message) return null;

  return (
    <div
      role="status"
      className="mb-5 rounded-xl border border-[#D9EAB5] bg-[#F1FFCC] px-4 py-3 text-sm font-medium text-[#1f1e30]"
    >
      <span>{message}</span>
    </div>
  );
}

export default function ProjectActions({
  projectId,
  projectName,
  canDelete,
  canArchive,
}: ProjectActionsProps) {
  const queryClient = useQueryClient();

  const [deleting, setDeleting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [dialogAction, setDialogAction] = useState<DialogAction>(null);
  const [errorMessage, setErrorMessage] = useState("");

  const isProcessing = deleting || archiving;
  const isArchive = dialogAction === "archive";

  function openDialog(action: Exclude<DialogAction, null>) {
    if (isProcessing) return;
    setErrorMessage("");
    setDialogAction(action);
  }

  async function handleArchive() {
    if (archiving || deleting || !canArchive) return;

    setArchiving(true);
    setErrorMessage("");

    try {
      const supabase = createClient();

      const { error } = await supabase.rpc("archive_project_with_validation", {
        p_project_id: Number(projectId),
      });

      if (error) {
        const message = error.message?.toLowerCase() ?? "";

        if (message.includes("hanya admin")) {
          setErrorMessage("Hanya Admin yang dapat mengarsipkan proyek.");
        } else if (message.includes("task")) {
          setErrorMessage(
            "Masih ada task yang belum selesai. Selesaikan seluruh task terlebih dahulu.",
          );
        } else if (message.includes("milestone")) {
          setErrorMessage(
            "Masih ada milestone yang belum selesai. Selesaikan seluruh milestone terlebih dahulu.",
          );
        } else if (message.includes("laporan")) {
          setErrorMessage(
            "Masih ada laporan yang belum disetujui. Selesaikan review terlebih dahulu.",
          );
        } else if (message.includes("belum selesai")) {
          setErrorMessage(
            "Proyek belum selesai. Selesaikan proyek terlebih dahulu.",
          );
        } else if (message.includes("sudah diarsipkan")) {
          setErrorMessage("Proyek sudah diarsipkan.");
        } else if (message.includes("tidak ditemukan")) {
          setErrorMessage("Proyek tidak ditemukan.");
        } else {
          setErrorMessage("Proyek gagal diarsipkan. Silakan coba lagi.");
        }

        if (error.code !== "P0001" && error.code !== "42501") {
          console.error("Gagal mengarsipkan proyek:", error);
        }

        return;
      }

      // Catat aktivitas pengarsipan dari frontend.
      // Project ID tetap valid karena proyek hanya diarsipkan, bukan dihapus.
      try {
        const { error: logError } = await createActivityLog({
          action: "ARCHIVE_PROJECT",
          description: `Mengarsipkan proyek "${projectName}" beserta seluruh data terkait.`,
          projectId: Number(projectId),
          metadata: {
            project_id: projectId,
            project_name: projectName,
            old_is_archived: false,
            new_is_archived: true,
          },
        });

        if (logError) {
          console.error("Gagal mencatat aktivitas arsip proyek:", logError);
        }
      } catch (logError) {
        console.error("Gagal mencatat aktivitas arsip proyek:", logError);
      }

      // Perbarui cache Files setelah proyek berhasil diarsipkan
      queryClient.setQueriesData<
        Array<{ project_id?: number | string | null }>
      >({ queryKey: ["files"] }, (current) => {
        if (!current) return current;

        return current.filter(
          (file) => String(file.project_id) !== String(projectId),
        );
      });

      void queryClient.invalidateQueries({
        queryKey: ["files"],
      });

      setDialogAction(null);

      window.dispatchEvent(
        new CustomEvent("project-action-success", {
          detail: {
            message: "Proyek berhasil diarsipkan.",
          },
        }),
      );
    } catch {
      setErrorMessage("Terjadi kesalahan saat mengarsipkan proyek.");
    } finally {
      setArchiving(false);
    }
  }

  async function handleDelete() {
    if (deleting || archiving || !canDelete) return;

    setDeleting(true);
    setErrorMessage("");

    try {
      const supabase = createClient();

      const { data: deletedProject, error } = await supabase
        .from("projects")
        .delete()
        .eq("id", projectId)
        .select("id, project_name, client_id")
        .maybeSingle();

      if (error) {
        const databaseMessage = error.message?.trim() || "";
        const normalizedMessage = databaseMessage.toLowerCase();

        if (normalizedMessage.includes("hanya admin") || normalizedMessage.includes("project manager")) {
          setErrorMessage("Hanya Admin dan Project Manager yang dapat menghapus proyek.");
        } else if (error.code === "P0001") {
          setErrorMessage(databaseMessage || "Proyek tidak dapat dihapus karena masih memiliki data terkait.");
        } else {
          setErrorMessage("Proyek gagal dihapus. Silakan coba lagi.");
        }

        // P0001 merupakan exception validasi yang memang ditangani aplikasi.
        // Error teknis lainnya tetap dicatat di console.
        if (error.code !== "P0001") {
          console.error("Gagal menghapus proyek:", {
            message: error.message,
            code: error.code,
            details: error.details,
            hint: error.hint,
          });
        }

        return;
      }

      if (!deletedProject) {
        setErrorMessage(
          "Proyek tidak ditemukan atau kamu tidak memiliki izin untuk menghapusnya.",
        );
        return;
      }

      // Activity log bersifat best-effort, sama seperti pencatatan pada Klien.
      // Kegagalan mencatat log tidak membatalkan penghapusan proyek.
      try {
        const { error: logError } = await createActivityLog({
          action: "DELETE_PROJECT",
          description: `Menghapus proyek "${deletedProject.project_name}".`,
          projectId: null,
          metadata: {
            project_id: deletedProject.id,
            project_name: deletedProject.project_name,
            client_id: deletedProject.client_id,
          },
        });

        if (logError) {
          console.error("Gagal mencatat activity log:", logError);
        }
      } catch (logError) {
        console.error("Gagal mencatat activity log:", logError);
      }

      setDialogAction(null);

      window.dispatchEvent(
        new CustomEvent("project-delete-success", {
          detail: {
            message: "Proyek berhasil dihapus.",
          },
        }),
      );
    } catch (error) {
      console.error("Terjadi kesalahan saat menghapus proyek:", error);

      setErrorMessage(
        "Terjadi kesalahan saat menghapus proyek. Silakan coba lagi.",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="flex flex-col items-start gap-2">
        <div className="flex items-center gap-3">
          {/* EDIT */}
          <Link
            href={`/dashboard/projects/${projectId}/edit`}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#65A30D] bg-[#f1ffcc] px-3 py-1.5 text-sm font-normal text-[#65A30D] transition-colors hover:bg-[#e7f7b8]"
          >
            Edit
          </Link>

          {/* ARSIPKAN */}
          {canArchive && (
            <button
              type="button"
              onClick={() => openDialog("archive")}
              disabled={isProcessing}
              className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#D97706] bg-[#feefd2] px-3 py-1.5 text-sm font-normal text-[#D97706] transition-colors hover:bg-[#f9e4bd] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Arsipkan
            </button>
          )}

          {/* HAPUS */}
          {canDelete && (
            <button
              type="button"
              onClick={() => openDialog("delete")}
              disabled={isProcessing}
              className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#DC2626] bg-[#fce2d3] px-3 py-1.5 text-sm font-normal text-[#DC2626] transition-colors hover:bg-[#f7d3c1] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Hapus
            </button>
          )}
        </div>
      </div>

      {/* POPUP KONFIRMASI */}
      {dialogAction && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4 py-6 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isProcessing) {
              setDialogAction(null);
              setErrorMessage("");
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirmation-title"
            aria-describedby="confirmation-description"
            className="w-full max-w-sm rounded-2xl border border-[#EEEEEE] bg-white p-6 shadow-[0_20px_60px_rgba(0,0,0,0.18)]"
          >
            {/* IKON */}
            <div
              className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
                isArchive ? "bg-[#F1FFCC]" : "bg-[#fce2d3]"
              }`}
            >
              {isArchive ? (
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
                  archive
                </span>
              ) : (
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
              )}
            </div>

            {/* JUDUL DAN DESKRIPSI */}
            <div className="mt-5 text-center">
              <h2
                id="confirmation-title"
                className="text-lg font-semibold text-[#1f1e30]"
              >
                {isArchive ? "Arsipkan Proyek?" : "Hapus Proyek?"}
              </h2>

              <p
                id="confirmation-description"
                className="mx-auto mt-2 max-w-[300px] text-center text-sm leading-6 text-[#777777] [text-wrap:balance]"
              >
                {isArchive ? (
                  <>
                    Apakah kamu yakin ingin mengarsipkan proyek{" "}
                    <span className="font-semibold text-[#1f1e30]">
                      {projectName}
                    </span>
                    ? Proyek tidak lagi ditampilkan dalam daftar aktif dan dapat
                    dipulihkan kembali.
                  </>
                ) : (
                  <>
                    Apakah kamu yakin ingin menghapus proyek{" "}
                    <span className="font-semibold text-[#1f1e30]">
                      {projectName}
                    </span>
                    ? Proyek hanya dapat dihapus jika seluruh task dan
                    milestone berstatus Belum Dimulai atau seluruhnya Selesai.
                    Data klien tetap aman.
                  </>
                )}
              </p>

              {/* ERROR DI DALAM POPUP */}
              {errorMessage && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-left text-xs text-red-600"
                >
                  {errorMessage}
                </p>
              )}
            </div>

            {/* TOMBOL */}
            <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setDialogAction(null);
                  setErrorMessage("");
                }}
                disabled={isProcessing}
                className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center rounded-xl bg-[#1f1e30] px-4 text-sm font-[500] [font-family:inherit] text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={isArchive ? handleArchive : handleDelete}
                disabled={isProcessing}
                className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center rounded-xl bg-[#B7FE1A] px-4 text-sm font-[600] [font-family:inherit] text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isProcessing
                  ? isArchive
                    ? "Mengarsipkan..."
                    : "Menghapus..."
                  : isArchive
                    ? "Arsipkan"
                    : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
