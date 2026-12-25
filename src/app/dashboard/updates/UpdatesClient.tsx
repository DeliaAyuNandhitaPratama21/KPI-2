"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase/client";

type Update = {
  id: string;
  project_id: string;
  title: string;
  content: string;
  client_visible: boolean | null;
  created_at: string;
  created_by: string | null;
  projects: {
    project_name: string;
    is_archived: boolean;
  } | null;
};

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
};

type Props = {
  updates: Update[];
  users: User[];
  search: string;
  role: string;
};

const TEXT = {
  sectionTitle: "text-lg font-semibold text-[#1f1e30]",
  subtitle: "mt-1 text-sm text-[#777777]",
  primary: "text-sm font-medium text-[#1f1e30]",
  secondary: "text-sm text-[#555563]",
  action:
    "inline-flex items-center text-sm font-medium text-[#65A30D] transition-colors hover:text-[#4D7C0F]",
  primaryButton:
    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-4 text-sm font-[500] text-[#1f1e30] transition-colors hover:bg-[#a8ed12] sm:w-[130px]",
};

export default function UpdatesClient({ updates, users, search, role }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [supabase] = useState(() => createClient());

  const [updateList, setUpdateList] = useState(updates);
  const [searchInput, setSearchInput] = useState(search);
  const [expandedProjectIds, setExpandedProjectIds] = useState<string[]>([]);
  const [expandedStateRestored, setExpandedStateRestored] = useState(false);

  // Pulihkan dropdown hanya ketika kembali dari halaman Edit Update.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("updates-expanded-projects");
      sessionStorage.removeItem("updates-expanded-projects");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setExpandedProjectIds(parsed);
      }
    } catch (error) {
      console.error("Gagal memulihkan dropdown proyek:", error);
    } finally {
      setExpandedStateRestored(true);
    }
  }, []);

  // Sinkronkan data ketika hasil pencarian dari server berubah.
  useEffect(() => {
    setUpdateList(updates);
  }, [updates]);

  // Sinkronkan input ketika parameter URL berubah.
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  // Pencarian server-side otomatis dengan debounce 500 ms.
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

  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Update | null>(null);
  const [visibilityTarget, setVisibilityTarget] = useState<Update | null>(null);
  const [visibilityError, setVisibilityError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [success, setSuccess] = useState("");
  const [pendingSuccessMessage, setPendingSuccessMessage] = useState("");
  const [pendingDeleteNotification, setPendingDeleteNotification] =
    useState(false);

  // Baca notifikasi dari URL setelah tambah atau edit.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const notification = params.get("success");

    const messages: Record<string, string> = {
      created: "Update proyek berhasil ditambahkan.",
      updated: "Update proyek berhasil diperbarui.",
    };
    const message = notification ? messages[notification] : "";

    if (!message) return;

    // Buka dropdown proyek terkait setelah update berhasil ditambahkan.
    if (notification === "created") {
      const projectId = params.get("project_id");
      if (projectId) {
        setExpandedProjectIds((current) =>
          current.includes(projectId) ? current : [...current, projectId],
        );
      }
    }

    params.delete("success");
    params.delete("project_id");
    const queryString = params.toString();
    const cleanUrl = queryString ? `${pathname}?${queryString}` : pathname;
    window.history.replaceState(window.history.state, "", cleanUrl);
    setPendingSuccessMessage(message);
  }, [pathname]);

  // Scroll ke atas terlebih dahulu, lalu tampilkan notifikasi selama 3 detik.
  useEffect(() => {
    if (!pendingSuccessMessage) return;

    let fallbackTimeout: ReturnType<typeof setTimeout> | undefined;

    const showNotification = () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);
      setSuccess(pendingSuccessMessage);
      setPendingSuccessMessage("");
    };

    if (window.scrollY <= 0) {
      showNotification();
      return;
    }

    window.addEventListener("scrollend", showNotification, { once: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
    fallbackTimeout = setTimeout(showNotification, 3000);

    return () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);
    };
  }, [pendingSuccessMessage]);

  // Hilangkan notifikasi sukses secara otomatis setelah 3 detik.
  useEffect(() => {
    if (!success) return;

    const timeout = setTimeout(() => setSuccess(""), 3000);
    return () => clearTimeout(timeout);
  }, [success]);

  // Tampilkan notifikasi setelah update dihapus dan scroll ke atas selesai.
  useEffect(() => {
    if (!pendingDeleteNotification) return;

    let fallbackTimeout: ReturnType<typeof setTimeout> | undefined;

    const showNotification = () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);
      setPendingDeleteNotification(false);
      setSuccess("Update proyek berhasil dihapus.");
    };

    if (window.scrollY <= 0) {
      showNotification();
      return;
    }

    window.addEventListener("scrollend", showNotification, { once: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
    fallbackTimeout = setTimeout(showNotification, 3000);

    return () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);
    };
  }, [pendingDeleteNotification]);

  const petaPengguna = useMemo(
    () => new Map(users.map((user) => [user.id, user])),
    [users],
  );

  // Filter pencarian hanya dihitung ulang ketika data atau kata kunci berubah.
  const filteredUpdates = useMemo(() => {
    const keyword = searchInput.trim().toLowerCase();

    return updateList.filter(
      (item) =>
        !keyword ||
        item.title.toLowerCase().includes(keyword) ||
        (item.projects?.project_name ?? "").toLowerCase().includes(keyword),
    );
  }, [updateList, searchInput]);

  // Kelompokkan update berdasarkan proyek.
  const projectGroups = useMemo(() => {
    const groups = new Map<
      string,
      { projectId: string; projectName: string; updates: Update[] }
    >();

    filteredUpdates.forEach((item) => {
      const existing = groups.get(item.project_id);

      if (existing) {
        existing.updates.push(item);
      } else {
        groups.set(item.project_id, {
          projectId: item.project_id,
          projectName: item.projects?.project_name ?? "Proyek tanpa nama",
          updates: [item],
        });
      }
    });

    return Array.from(groups.values()).sort((a, b) =>
      a.projectName.localeCompare(b.projectName, "id"),
    );
  }, [filteredUpdates]);

  const toggleProject = (projectId: string) => {
    setExpandedProjectIds((current) =>
      current.includes(projectId)
        ? current.filter((id) => id !== projectId)
        : [...current, projectId],
    );
  };

  // Admin dapat mengelola semua update.
  // PM dapat mengelola update yang dibuat oleh PM (termasuk PM lain),
  // selama proyeknya termasuk proyek PIC PM tersebut.
  // Update buatan Admin atau pembuat yang tidak diketahui tidak dapat dikelola PM.
  const canManageUpdates = role === "Admin" || role === "Project Manager";
  const canCreateUpdates = canManageUpdates;

  const isCreatedByProjectManager = (item: Update) => {
    if (!item.created_by) return false;

    const creator = petaPengguna.get(item.created_by);
    return creator?.role === "Project Manager";
  };

  const canEditUpdate = (item: Update) =>
    role === "Admin" ||
    (role === "Project Manager" && isCreatedByProjectManager(item));

  const canDeleteUpdate = (item: Update) =>
    role === "Admin" ||
    (role === "Project Manager" && isCreatedByProjectManager(item));

  // Mengubah visibilitas juga merupakan UPDATE, sehingga mengikuti batasan yang sama.
  const canChangeVisibility = (item: Update) =>
    role === "Admin" ||
    (role === "Project Manager" && isCreatedByProjectManager(item));

  // KONFIRMASI UBAH VISIBILITAS PEMBARUAN
  const openVisibilityDialog = (item: Update) => {
    if (!canChangeVisibility(item) || loadingId !== null) return;
    setVisibilityError("");
    setVisibilityTarget(item);
  };

  const closeVisibilityDialog = () => {
    if (loadingId !== null) return;
    setVisibilityTarget(null);
    setVisibilityError("");
  };

  const toggleVisibility = async () => {
    if (
      !visibilityTarget ||
      !canChangeVisibility(visibilityTarget) ||
      loadingId !== null
    )
      return;

    const item = visibilityTarget;
    const newVisibility = !item.client_visible;
    setLoadingId(item.id);
    setVisibilityError("");

    try {
      const { data, error } = await supabase
        .from("project_updates")
        .update({ client_visible: newVisibility })
        .eq("id", item.id)
        .select("id")
        .maybeSingle();

      if (error || !data) {
        console.error(
          "Gagal mengubah visibilitas pembaruan:",
          error ?? "Tidak ada data yang diperbarui.",
        );
        setVisibilityError("Gagal mengubah visibilitas pembaruan.");
        return;
      }

      setUpdateList((current) =>
        current.map((update) =>
          update.id === item.id
            ? { ...update, client_visible: newVisibility }
            : update,
        ),
      );

      // Catat perubahan visibilitas setelah perubahan database berhasil.
      // Kegagalan pencatatan log tidak membatalkan perubahan visibilitas.
      try {
        const projectName =
          item.projects?.project_name ?? "Proyek tanpa nama";

        const { error: logError } = await supabase.rpc("create_activity_log", {
          p_action: newVisibility
            ? "ENABLE_PROJECT_UPDATE_VISIBILITY"
            : "DISABLE_PROJECT_UPDATE_VISIBILITY",
          p_description: newVisibility
            ? `Mengaktifkan visibilitas update proyek "${item.title}" pada proyek "${projectName}".`
            : `Menonaktifkan visibilitas update proyek "${item.title}" pada proyek "${projectName}".`,
          p_project_id: Number(item.project_id),
          p_metadata: {
            update_id: item.id,
            update_title: item.title,
            project_id: item.project_id,
            project_name: item.projects?.project_name ?? null,
            old_client_visible: Boolean(item.client_visible),
            new_client_visible: newVisibility,
          },
        });

        if (logError) {
          console.error("Gagal mencatat perubahan visibilitas update proyek:", {
            message: logError.message,
            details: logError.details,
            hint: logError.hint,
            code: logError.code,
          });
        }
      } catch (logError) {
        console.error(
          "Kesalahan saat mencatat perubahan visibilitas update proyek:",
          logError,
        );
      }

      setVisibilityTarget(null);
      setPendingSuccessMessage(
        newVisibility
          ? "Update proyek berhasil ditampilkan kepada klien."
          : "Update proyek berhasil disembunyikan dari klien.",
      );
      router.refresh();
    } catch (toggleError) {
      console.error("Kesalahan saat mengubah visibilitas:", toggleError);
      setVisibilityError(
        "Terjadi kesalahan saat mengubah visibilitas pembaruan.",
      );
    } finally {
      setLoadingId(null);
    }
  };

  // HAPUS PEMBARUAN
  const openDeleteDialog = (item: Update) => {
    if (!canDeleteUpdate(item) || loadingId !== null) return;
    setDeleteError("");
    setDeleteTarget(item);
  };

  const closeDeleteDialog = () => {
    if (loadingId !== null) return;
    setDeleteTarget(null);
    setDeleteError("");
  };

  const deleteUpdate = async () => {
    if (!deleteTarget || !canDeleteUpdate(deleteTarget) || loadingId !== null)
      return;

    const target = deleteTarget;
    setLoadingId(target.id);
    setDeleteError("");

    try {
      const { data, error } = await supabase
        .from("project_updates")
        .delete()
        .eq("id", target.id)
        .select("id")
        .maybeSingle();

      if (error || !data) {
        console.error(
          "Gagal menghapus pembaruan:",
          error ?? "Tidak ada data yang dihapus.",
        );
        setDeleteError(
          error
            ? `Gagal menghapus pembaruan: ${error.message}`
            : "Gagal menghapus pembaruan: data tidak ditemukan atau akses ditolak.",
        );
        return;
      }

      // Catat aktivitas melalui RPC menggunakan client Supabase yang sama.
      // RPC menjalankan create_activity_log() dengan session Admin yang aktif.
      try {
        const { error: logError } = await supabase.rpc("create_activity_log", {
          p_action: "DELETE_PROJECT_UPDATE",
          p_description: `Menghapus update proyek "${target.title}" pada proyek "${target.projects?.project_name ?? ""}".`,
          p_project_id: Number(target.project_id),
          p_metadata: {
            update_id: target.id,
            title: target.title,
            project_name: target.projects?.project_name ?? null,
          },
        });

        if (logError) {
          console.error("Gagal mencatat DELETE_PROJECT_UPDATE:", {
            message: logError.message,
            details: logError.details,
            hint: logError.hint,
            code: logError.code,
          });
        } else {
          console.info("Activity log DELETE_PROJECT_UPDATE berhasil dicatat.");
        }
      } catch (logError) {
        console.error("Kesalahan saat mencatat DELETE_PROJECT_UPDATE:", logError);
      }

      // Hilangkan update dari daftar, lalu tampilkan notifikasi setelah scroll ke atas.
      setUpdateList((current) =>
        current.filter((item) => item.id !== target.id),
      );
      setDeleteTarget(null);
      setPendingDeleteNotification(true);
      router.refresh();
    } catch (deleteError) {
      console.error("Kesalahan saat menghapus pembaruan:", deleteError);
      setDeleteError("Terjadi kesalahan saat menghapus pembaruan.");
    } finally {
      setLoadingId(null);
    }
  };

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
            className="shrink-0 text-[#777777]"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>

          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari proyek, update proyek..."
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

        <div className="flex w-full justify-end md:w-[130px] md:shrink-0">
          {canCreateUpdates && (
            <Link href="/dashboard/updates/new" className={TEXT.primaryButton}>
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
              Tambah
            </Link>
          )}
        </div>
      </div>

      {/* DAFTAR UPDATE DIKELOMPOKKAN BERDASARKAN PROYEK */}
      <section className="max-w-full overflow-hidden rounded-2xl border border-[#EEEEEE] bg-white shadow-[0_2px_10px_rgba(31,30,48,0.04)]">
        <div className="border-b border-[#EEEEEE] px-5 py-5 sm:px-6">
          <h2 className={TEXT.sectionTitle}>Daftar Update Proyek</h2>
          <p className={TEXT.subtitle}>
            {filteredUpdates.length} update dari {projectGroups.length} proyek
          </p>
        </div>

        {projectGroups.length > 0 ? (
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
                    className="flex w-full flex-col gap-5 p-5 text-left sm:flex-row sm:items-center sm:gap-6 sm:px-6 sm:py-6"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#f1ffcc] text-[#1f1e30]">
                        <ProjectIcon />
                      </div>

                      <div className="min-w-0">
                        <h3 className="line-clamp-2 break-words text-sm font-semibold text-[#1f1e30]">
                          {project.projectName}
                        </h3>
                        <p className="mt-1 text-sm text-[#777777]">
                          {project.updates.length} update
                        </p>
                      </div>
                    </div>

                    <div className="ml-auto flex items-center justify-end">
                      <span
                        className={`ml-auto shrink-0 text-[#777777] transition-transform ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      >
                        <ChevronIcon />
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-[#EEEEEE]">
                      <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-[#D6D3D1] scrollbar-track-transparent hover:scrollbar-thumb-[#A8A8A8]">
                        <table className="w-full min-w-[850px] table-auto border-collapse">
                          <thead>
                            <tr className="border-b border-[#EEEEEE] bg-[#fafaf9] text-left text-xs font-semibold uppercase tracking-wide text-[#777777]">
                              <th className="px-5 py-4">Pembaruan</th>
                              <th className="whitespace-nowrap px-5 py-4">
                                Dibuat Oleh
                              </th>
                              <th className="whitespace-nowrap px-5 py-4">
                                Tanggal
                              </th>
                              <th className="whitespace-nowrap px-5 py-4">
                                Visibilitas
                              </th>
                              {canManageUpdates && (
                                <th className="whitespace-nowrap px-5 py-4 text-center">
                                  Tindakan
                                </th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {project.updates.map((item) => {
                              const pengguna = item.created_by
                                ? petaPengguna.get(item.created_by)
                                : null;

                              return (
                                <tr
                                  key={item.id}
                                  className="border-b border-[#EEEEEE] last:border-b-0"
                                >
                                  <td className="px-5 py-4">
                                    <p className="text-sm font-medium text-[#1f1e30]">
                                      <span className="block max-w-[280px] truncate">
                                        {item.title || "-"}
                                      </span>
                                    </p>
                                    {item.content && (
                                      <p className="mt-1 max-w-[320px] truncate text-xs text-[#777777]">
                                        {item.content}
                                      </p>
                                    )}
                                  </td>

                                  <td className="px-5 py-4 align-middle">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                      <span className="text-sm font-medium leading-5 text-[#1f1e30]">
                                        {pengguna?.name ?? "-"}
                                      </span>
                                      {pengguna?.role && (
                                        <span
                                          title={pengguna.role}
                                          className={`inline-flex shrink-0 items-center justify-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                            pengguna.role === "Project Manager"
                                              ? "bg-[#DCE8F2] text-[#1f1e30]"
                                              : "bg-[#fce2d3] text-[#1f1e30]"
                                          }`}
                                        >
                                          {pengguna.role === "Project Manager"
                                            ? "PM"
                                            : pengguna.role}
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  <td className="whitespace-nowrap px-5 py-4">
                                    <span className="text-xs text-[#555563]">
                                      {formatUpdateDate(item.created_at)}
                                    </span>
                                  </td>

                                  <td className="px-5 py-4 align-middle">
                                    <div className="flex h-full items-center">
                                      {canChangeVisibility(item) ? (
                                        <VisibilityToggle
                                          checked={Boolean(item.client_visible)}
                                          disabled={loadingId === item.id}
                                          onChange={() =>
                                            openVisibilityDialog(item)
                                          }
                                        />
                                      ) : (
                                        <span
                                          className={`inline-flex items-center justify-center rounded-full px-3 py-1 text-xs font-medium text-[#1f1e30] ${
                                            item.client_visible
                                              ? "bg-[#f1ffcc]"
                                              : "bg-[#F5F5F4]"
                                          }`}
                                        >
                                          {item.client_visible
                                            ? "Klien"
                                            : "Internal"}
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  {canManageUpdates && (
                                    <td className="px-5 py-4 text-center">
                                      <div className="flex items-center justify-center gap-3">
                                        {canEditUpdate(item) && (
                                          <Link
                                            href={`/dashboard/updates/${item.id}/edit`}
                                            onClick={() =>
                                              sessionStorage.setItem(
                                                "updates-expanded-projects",
                                                JSON.stringify(
                                                  expandedProjectIds,
                                                ),
                                              )
                                            }
                                            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#65A30D] bg-[#f1ffcc] px-3 py-1.5 text-sm font-normal text-[#65A30D] transition-colors hover:bg-[#e7f7b8]"
                                          >
                                            Edit
                                          </Link>
                                        )}

                                        {canDeleteUpdate(item) && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openDeleteDialog(item)
                                            }
                                            disabled={loadingId === item.id}
                                            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#DC2626] bg-[#fce2d3] px-3 py-1.5 text-sm font-normal text-[#DC2626] transition-colors hover:bg-[#f7d3c1] disabled:cursor-not-allowed disabled:opacity-50"
                                          >
                                            {loadingId === item.id
                                              ? "Menghapus..."
                                              : "Hapus"}
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  )}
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
          <div className="flex min-h-[254px] flex-col items-center justify-center px-5 py-13 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#f1ffcc] text-[#1f1e30]">
              <UpdateEmptyIcon />
            </div>

            <h3 className="mt-4 text-sm font-semibold text-[#1f1e30]">
              {searchInput
                ? "Pembaruan Tidak Ditemukan"
                : "Belum Ada Update Proyek"}
            </h3>

            <p className="mt-1 text-sm text-[#777777]">
              {searchInput
                ? "Tidak ada pembaruan yang sesuai dengan pencarian."
                : "Belum ada update proyek yang terdaftar untuk ditampilkan."}
            </p>

            {!searchInput && canCreateUpdates && (
              <Link
                href="/dashboard/updates/new"
                className={`${TEXT.action} mt-5 justify-center whitespace-nowrap`}
              >
                Tambah Update Proyek Pertama
              </Link>
            )}
          </div>
        )}
      </section>

      {/* POPUP KONFIRMASI VISIBILITAS PEMBARUAN */}
      {visibilityTarget && canChangeVisibility(visibilityTarget) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeVisibilityDialog();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="visibility-update-title"
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f1ffcc] text-[#1f1e30]">
              <span
                className="material-symbols-outlined"
                aria-hidden="true"
                style={{ fontSize: "28px", fontWeight: 400, lineHeight: 1 }}
              >
                {visibilityTarget.client_visible
                  ? "visibility_off"
                  : "visibility"}
              </span>
            </div>

            <div className="mt-5 text-center">
              <h2
                id="visibility-update-title"
                className="text-lg font-semibold text-[#1f1e30]"
              >
                {visibilityTarget.client_visible
                  ? "Sembunyikan Update?"
                  : "Tampilkan Update kepada Klien?"}
              </h2>
              <p className="mx-auto mt-3 w-full max-w-[300px] text-center text-sm leading-6 text-[#777777] [text-wrap:balance]">
                {visibilityTarget.client_visible
                  ? "Update ini tidak akan dapat dilihat klien melalui halaman proyek publik."
                  : "Update ini akan dapat dilihat klien melalui halaman proyek publik."}
              </p>
              <p className="mt-3 break-words text-sm font-semibold text-[#1f1e30] [overflow-wrap:anywhere]">
                “{visibilityTarget.title}”
              </p>
            </div>

            {visibilityError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-left text-sm text-red-600"
              >
                {visibilityError}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={closeVisibilityDialog}
                disabled={loadingId !== null}
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-[#1f1e30] px-5 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={toggleVisibility}
                disabled={loadingId !== null}
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-[#B7FE1A] px-5 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
              >
                {loadingId === visibilityTarget.id
                  ? "Memproses..."
                  : visibilityTarget.client_visible
                    ? "Sembunyikan"
                    : "Tampilkan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP KONFIRMASI HAPUS PEMBARUAN */}
      {deleteTarget && canDeleteUpdate(deleteTarget) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDeleteDialog();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-update-title"
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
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

            <div className="mt-5 text-center">
              <h2
                id="delete-update-title"
                className="text-lg font-semibold text-[#1f1e30]"
              >
                Hapus Pembaruan?
              </h2>
              <p className="mx-auto mt-3 w-full max-w-[300px] text-center text-sm leading-6 text-[#777777] [text-wrap:balance]">
                Apakah kamu yakin ingin menghapus pembaruan{" "}
                <span className="break-words font-semibold text-[#1f1e30] [overflow-wrap:anywhere]">
                  “{deleteTarget.title}”
                </span>
                ? Data yang dihapus tidak dapat dipulihkan.
              </p>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-left text-sm text-red-600"
              >
                {deleteError}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={closeDeleteDialog}
                disabled={loadingId !== null}
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-[#1f1e30] px-5 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={deleteUpdate}
                disabled={loadingId !== null}
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-[#B7FE1A] px-5 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
              >
                {loadingId === deleteTarget.id ? "Menghapus..." : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

const updateDateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function formatUpdateDate(value: string | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return updateDateFormatter.format(date);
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

// IKON PROYEK
function ProjectIcon() {
  return (
    <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
      business
    </span>
  );
}

// IKON KETIKA BELUM ADA UPDATE PROYEK
function UpdateEmptyIcon() {
  return (
    <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
      edit_note
    </span>
  );
}
