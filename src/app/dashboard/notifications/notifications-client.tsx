"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase/client";
import Link from "next/link";

type Notification = {
  id: number;
  type: string;
  title: string;
  message: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

type FilterType = "all" | "unread" | "read";
type DeleteAction = "single" | "selected" | "all";

const PAGE_SIZE = 20;

export default function NotificationsClient() {
  // Buat client Supabase satu kali selama komponen hidup.
  const [supabase] = useState(() => createClient());
  const router = useRouter();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [activeFilter, setActiveFilter] = useState<FilterType>("all");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [confirmDelete, setConfirmDelete] = useState<DeleteAction | null>(null);
  const [singleDeleteId, setSingleDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const fetchRequestIdRef = useRef(0);

  async function fetchUnreadCount() {
    const { count, error } = await supabase
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .is("read_at", null);

    if (!error) {
      setUnreadCount(count ?? 0);
    }
  }

  async function fetchNotifications(reset = false) {
    // Setiap reset membatalkan hasil request sebelumnya (misalnya saat filter berubah).
    const requestId = reset
      ? ++fetchRequestIdRef.current
      : fetchRequestIdRef.current;

    if (reset) {
      setLoading(true);
    } else {
      if (loadingMore) return;
      setLoadingMore(true);
    }

    const start = reset ? 0 : notifications.length;
    const end = start + PAGE_SIZE - 1;

    let query = supabase
      .from("notifications")
      .select("id, type, title, message, link, read_at, created_at")
      .order("created_at", { ascending: false })
      .range(start, end);

    if (activeFilter === "unread") {
      query = query.is("read_at", null);
    } else if (activeFilter === "read") {
      query = query.not("read_at", "is", null);
    }

    try {
      const { data, error } = await query;

      // Abaikan hasil lama jika pengguna sudah mengganti filter.
      if (requestId !== fetchRequestIdRef.current) return;

      if (!error && data) {
        const fetched = data as Notification[];

        setNotifications((prev) =>
          reset ? fetched : [...prev, ...fetched],
        );

        setHasMore(fetched.length === PAGE_SIZE);
      } else if (error) {
        console.error("Gagal mengambil notifikasi:", error);
      }
    } finally {
      if (requestId === fetchRequestIdRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }

  useEffect(() => {
    setNotifications([]);
    setHasMore(true);
    setSelectedIds([]);
    setSelectionMode(false);
    fetchNotifications(true);
  }, [activeFilter]);

  useEffect(() => {
    fetchUnreadCount();
  }, []);

  useEffect(() => {
    if (!toastMessage) return;

    window.scrollTo({ top: 0, behavior: "smooth" });

    const timeout = window.setTimeout(() => {
      setToastMessage(null);
    }, 3000);

    return () => window.clearTimeout(timeout);
  }, [toastMessage]);

  async function markAsRead(notificationId: number) {
    const notification = notifications.find(
      (item) => item.id === notificationId,
    );

    if (!notification || notification.read_at) return;

    const now = new Date().toISOString();

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: now })
      .eq("id", notificationId);

    if (!error) {
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notificationId ? { ...item, read_at: now } : item,
        ),
      );

      setUnreadCount((prev) => Math.max(0, prev - 1));

      if (activeFilter === "unread") {
        setNotifications((prev) =>
          prev.filter((item) => item.id !== notificationId),
        );
      }
    }
  }

  async function markAllAsRead() {
    if (unreadCount === 0) return;

    const now = new Date().toISOString();

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: now })
      .is("read_at", null);

    if (!error) {
      if (activeFilter === "unread") {
        setNotifications([]);
        setHasMore(false);
      } else {
        setNotifications((prev) =>
          prev.map((item) => ({
            ...item,
            read_at: item.read_at ?? now,
          })),
        );
      }

      setUnreadCount(0);
    }
  }

  function toggleSelection(notificationId: number) {
    setSelectedIds((prev) =>
      prev.includes(notificationId)
        ? prev.filter((id) => id !== notificationId)
        : [...prev, notificationId],
    );
  }

  function toggleSelectAll() {
    const allSelected = notifications.every((item) =>
      selectedIds.includes(item.id),
    );

    if (allSelected) {
      setSelectedIds((prev) =>
        prev.filter((id) => !notifications.some((item) => item.id === id)),
      );
    } else {
      setSelectedIds((prev) => [
        ...new Set([...prev, ...notifications.map((item) => item.id)]),
      ]);
    }
  }

  function openDeleteConfirmation(action: DeleteAction, id?: number) {
    setConfirmDelete(action);
    setSingleDeleteId(id ?? null);
  }

  function closeDeleteConfirmation() {
    if (deleting) return;

    setConfirmDelete(null);
    setSingleDeleteId(null);
  }

  async function executeDelete() {
    if (!confirmDelete || deleting) return;

    setDeleting(true);

    let targetIds: number[] = [];

    if (confirmDelete === "single" && singleDeleteId !== null) {
      targetIds = [singleDeleteId];
    } else if (confirmDelete === "selected") {
      targetIds = selectedIds;
    }

    let error = null;

    if (confirmDelete === "all") {
      const result = await supabase
        .from("notifications")
        .delete()
        .not("id", "is", null);

      error = result.error;
    } else if (targetIds.length > 0) {
      const result = await supabase
        .from("notifications")
        .delete()
        .in("id", targetIds);

      error = result.error;
    }

    if (!error) {
      if (confirmDelete === "all") {
        setNotifications([]);
        setSelectedIds([]);
        setSelectionMode(false);
        setUnreadCount(0);
        setHasMore(false);
      } else {
        const deletedNotifications = notifications.filter((item) =>
          targetIds.includes(item.id),
        );

        const deletedUnreadCount = deletedNotifications.filter(
          (item) => !item.read_at,
        ).length;

        setNotifications((prev) =>
          prev.filter((item) => !targetIds.includes(item.id)),
        );

        setUnreadCount((prev) => Math.max(0, prev - deletedUnreadCount));

        setSelectedIds((prev) => prev.filter((id) => !targetIds.includes(id)));

        if (confirmDelete === "selected") {
          setSelectionMode(false);
          setSelectedIds([]);
        }
      }

      setConfirmDelete(null);
      setSingleDeleteId(null);
      setToastMessage(
        confirmDelete === "all"
          ? "Semua notifikasi berhasil dihapus."
          : confirmDelete === "selected"
            ? "Notifikasi terpilih berhasil dihapus."
            : "Notifikasi berhasil dihapus.",
      );
    } else {
      console.error("Gagal menghapus notifikasi:", error.message);
      setToastMessage("Gagal menghapus notifikasi. Silakan coba kembali.");
    }

    setDeleting(false);
  }

  function handleNotificationClick(notification: Notification) {
    if (selectionMode) {
      toggleSelection(notification.id);
      return;
    }

    markAsRead(notification.id);

    if (notification.link) {
      router.push(notification.link);
    }
  }

  function formatDate(date: string) {
    const notificationDate = new Date(date);
    const now = new Date();

    const diff = now.getTime() - notificationDate.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return "Baru saja";
    if (minutes < 60) return `${minutes} menit lalu`;
    if (hours < 24) return `${hours} jam lalu`;
    if (days < 7) return `${days} hari lalu`;

    return notificationDate.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  const filters: { label: string; value: FilterType }[] = [
    { label: "Semua", value: "all" },
    { label: "Belum dibaca", value: "unread" },
    { label: "Sudah dibaca", value: "read" },
  ];

  const allVisibleSelected =
    notifications.length > 0 &&
    notifications.every((item) => selectedIds.includes(item.id));

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        {/* TOAST NOTIFIKASI */}
        {toastMessage && (
          <div
            className={`mb-4 flex items-center gap-3 rounded-xl border px-4 py-3 ${
              toastMessage.startsWith("Gagal")
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-[#D9F99D] bg-[#F1FFC9] text-[#1F1D2E]"
            }`}
          >
            <p className="flex-1 text-sm font-medium">{toastMessage}</p>
          </div>
        )}

        {/* KEMBALI */}
        <div className="mb-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#65A30D] transition-colors hover:text-[#4D7C0F]"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
            Kembali
          </Link>
        </div>

        {/* FILTER */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {filters.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setActiveFilter(filter.value)}
                className={`flex h-11 items-center rounded-xl px-4 text-sm font-medium transition-colors ${
                  activeFilter === filter.value
                    ? "bg-[#B7FE1A] text-[#1F1D2E]"
                    : "border border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>

          {/* ACTION FILTER */}
          {!loading && notifications.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectionMode((prev) => !prev);
                  setSelectedIds([]);
                }}
                className={`flex h-11 items-center rounded-xl border px-4 text-sm font-medium transition-colors ${
                  selectionMode
                    ? "border-[#B7FE1A] bg-[#B7FE1A] text-[#1f1e30] hover:bg-[#B7FE1A]"
                    : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                {selectionMode ? "Batal memilih" : "Pilih"}
              </button>

              <button
                type="button"
                onClick={() => openDeleteConfirmation("all")}
                className="flex h-11 items-center rounded-xl border border-[#FF4D4D] bg-[#FFE3D9] px-4 text-sm font-medium text-[#FF2D2D] transition-colors hover:bg-[#FFD9CC]"
              >
                Hapus semua
              </button>
            </div>
          )}
        </div>

        {/* SELECTION TOOLBAR */}
        {selectionMode && notifications.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="flex items-center gap-2 text-sm font-medium text-[#1F1D2E]"
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                  allVisibleSelected
                    ? "border-[#B7FE1A] bg-[#B7FE1A]"
                    : "border-gray-300 bg-white"
                }`}
              >
                {allVisibleSelected && (
                  <span className="material-symbols-rounded text-[16px]">
                    check
                  </span>
                )}
              </span>
              {allVisibleSelected ? "Batalkan pilih semua" : "Pilih semua"}
            </button>

            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-500">
                {selectedIds.length} dipilih
              </span>

              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => openDeleteConfirmation("selected")}
                className="rounded-xl bg-red-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Hapus pilihan
              </button>
            </div>
          </div>
        )}

        {/* NOTIFICATION LIST */}
        <section className="max-w-full overflow-hidden rounded-2xl border border-[#EEEEEE] bg-white shadow-[0_2px_10px_rgba(31,30,48,0.04)]">
          {notifications.length === 0 ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center px-5 py-13 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F1FFCC]">
                <span
                  className="material-symbols-outlined text-[#1f1e30]"
                  aria-hidden="true"
                  style={{
                    fontSize: "22px",
                    fontWeight: 400,
                    lineHeight: 1,
                    fontFeatureSettings: '"liga"',
                  }}
                >
                  notifications_off
                </span>
              </div>

              <h3 className="mt-4 text-sm font-semibold text-[#1f1e30]">
                {activeFilter === "unread"
                  ? "Tidak Ada Notifikasi Belum Dibaca"
                  : activeFilter === "read"
                    ? "Tidak Ada Notifikasi yang Sudah Dibaca"
                    : "Belum Ada Notifikasi"}
              </h3>

              <p className="mt-1 text-sm text-[#777777]">
                Notifikasi aktivitas akan muncul di sini.
              </p>
            </div>
          ) : (
            <>
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`flex items-center gap-3 border-b border-gray-100 px-4 sm:px-5 transition-colors hover:bg-white ${
                    !notification.read_at ? "bg-[#B7FE1A]/[0.04]" : ""
                  }`}
                >
                  {/* CHECKBOX MODE */}
                  {selectionMode && (
                    <button
                      type="button"
                      onClick={() => toggleSelection(notification.id)}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        selectedIds.includes(notification.id)
                          ? "border-[#B7FE1A] bg-[#B7FE1A]"
                          : "border-gray-300 bg-white hover:border-gray-400"
                      }`}
                      aria-label="Pilih notifikasi"
                    >
                      {selectedIds.includes(notification.id) && (
                        <span className="material-symbols-rounded text-[16px] text-[#1F1D2E]">
                          check
                        </span>
                      )}
                    </button>
                  )}

                  {/* AREA NOTIFIKASI */}
                  <button
                    type="button"
                    onClick={() => handleNotificationClick(notification)}
                    className="flex min-w-0 flex-1 items-center gap-4 py-5 text-left"
                  >
                    {/* ICON */}
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#B7FE1A]/15">
                      <span className="material-symbols-rounded text-[24px] text-[#1F1D2E]">
                        {getNotificationIcon(notification.type)}
                      </span>
                    </div>

                    {/* CONTENT */}
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-[#1F1D2E]">
                        {notification.title}
                      </h3>

                      <p className="mt-1 text-sm leading-relaxed text-gray-500">
                        {notification.message}
                      </p>

                      <p className="mt-2 text-xs text-gray-400">
                        {formatDate(notification.created_at)}
                      </p>
                    </div>
                  </button>

                  {/* ACTION AREA */}
                  {!selectionMode && (
                    <div className="flex shrink-0 items-center gap-3 pl-1">
                      {/* INDIKATOR BELUM DIBACA */}
                      {!notification.read_at && (
                        <span
                          className="h-2.5 w-2.5 rounded-full bg-[#F54242]"
                          title="Belum dibaca"
                        />
                      )}

                      {/* TOMBOL HAPUS */}
                      <button
                        type="button"
                        onClick={() =>
                          openDeleteConfirmation("single", notification.id)
                        }
                        aria-label="Hapus notifikasi"
                        title="Hapus notifikasi"
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500"
                      >
                        <span className="material-symbols-rounded text-[20px]">
                          delete
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {/* LOAD MORE */}
              {hasMore && (
                <div className="flex justify-center px-5 py-5">
                  <button
                    type="button"
                    onClick={() => fetchNotifications(false)}
                    disabled={loadingMore || selectionMode}
                    className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-medium text-[#1F1D2E] transition-colors hover:bg-gray-50 disabled:opacity-50"
                  >
                    {loadingMore ? "Memuat..." : "Muat lebih banyak"}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6 backdrop-blur-sm"
          onClick={closeDeleteConfirmation}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl border border-[#EEEEEE] bg-white p-6 shadow-xl sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            {/* ICON */}
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fce2d3] text-[#1f1e30]">
              <span className="material-symbols-rounded text-[28px] text-[#1f1e30]">
                delete
              </span>
            </div>

            {/* TITLE */}
            <h2 className="mt-5 text-center text-lg font-semibold text-[#1f1e30]">
              {confirmDelete === "all"
                ? "Hapus semua notifikasi?"
                : confirmDelete === "selected"
                  ? `Hapus ${selectedIds.length} notifikasi terpilih?`
                  : "Hapus notifikasi?"}
            </h2>

            {/* DESCRIPTION */}
            <p className="mx-auto mt-4 max-w-[300px] text-center text-sm leading-6 text-[#777777] [text-wrap:balance]">
              {confirmDelete === "all"
                ? "Semua notifikasi milik akun Anda akan dihapus secara permanen. Tindakan ini tidak dapat dibatalkan."
                : confirmDelete === "selected"
                  ? "Notifikasi yang dipilih akan dihapus secara permanen dan tidak dapat dikembalikan."
                  : "Notifikasi ini akan dihapus secara permanen dan tidak dapat dikembalikan."}
            </p>

            {/* BUTTON */}
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                disabled={deleting}
                onClick={closeDeleteConfirmation}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#1f1e30] px-5 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={executeDelete}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-5 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
              >
                {deleting ? "Menghapus..." : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function getNotificationIcon(type: string) {
  switch (type) {
    case "project_deadline_soon":
      return "calendar_clock";

    case "project_overdue":
      return "event_busy";

    case "milestone_deadline_soon":
      return "flag";

    case "milestone_overdue":
      return "warning";

    case "task_deadline_soon":
      return "assignment";

    case "task_overdue":
      return "assignment_late";

    case "new_task_report":
      return "description";

    case "task_report_reviewed":
      return "rate_review";

    default:
      return "notifications";
  }
}
