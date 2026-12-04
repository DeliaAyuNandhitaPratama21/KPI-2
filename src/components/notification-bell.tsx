
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../lib/supabase/client";

type Notification = {
  id: number;
  type: string;
  title: string;
  message: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export default function NotificationBell() {
  const [supabase] = useState(() => createClient());
  const router = useRouter();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);

  const isFetchingRef = useRef(false);

  const fetchNotifications = useCallback(async () => {
    // Hindari request yang berjalan bersamaan.
    if (isFetchingRef.current) return;

    isFetchingRef.current = true;

    try {
      const { data, error } = await supabase
        .from("notifications")
        .select("id, type, title, message, link, read_at, created_at")
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) {
        console.error("Gagal mengambil notifikasi:", error);
        return;
      }

      if (data) {
        const notificationData = data as Notification[];

        setNotifications(notificationData);
        setUnreadCount(
          notificationData.filter((item) => !item.read_at).length,
        );
      }
    } finally {
      isFetchingRef.current = false;
    }
  }, [supabase]);

  // Ambil notifikasi saat komponen pertama kali dimuat.
  // Selanjutnya perbarui setiap 60 detik.
  useEffect(() => {
    fetchNotifications();

    const interval = setInterval(() => {
      fetchNotifications();
    }, 60000);

    return () => clearInterval(interval);
  }, [fetchNotifications]);

  // Perbarui notifikasi ketika dropdown dibuka.
  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen, fetchNotifications]);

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

    if (error) {
      console.error("Gagal menandai notifikasi:", error);
      return;
    }

    setNotifications((prev) =>
      prev.map((item) =>
        item.id === notificationId
          ? { ...item, read_at: now }
          : item,
      ),
    );

    setUnreadCount((prev) => Math.max(0, prev - 1));
  }

  async function markAllAsRead() {
    const unreadNotifications = notifications.filter(
      (item) => !item.read_at,
    );

    if (unreadNotifications.length === 0) return;

    const now = new Date().toISOString();

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: now })
      .is("read_at", null);

    if (error) {
      console.error("Gagal menandai semua notifikasi:", error);
      return;
    }

    setNotifications((prev) =>
      prev.map((item) => ({
        ...item,
        read_at: item.read_at ?? now,
      })),
    );

    setUnreadCount(0);
  }

  function handleNotificationClick(notification: Notification) {
    if (!notification.read_at) {
      markAsRead(notification.id);
    }

    setIsOpen(false);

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

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-white/5"
        aria-label="Notifikasi"
        aria-expanded={isOpen}
      >
        <span className="material-symbols-rounded text-[24px] text-[#1f1e30]">
          notifications
        </span>

        {unreadCount > 0 && (
          <span className="absolute right-[10px] top-[11px] h-2.5 w-2.5 rounded-full border-2 border-white bg-[#f54242]" />
        )}
      </button>

      {isOpen && (
        <>
          <button
            type="button"
            aria-label="Tutup notifikasi"
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-40 cursor-default"
          />

          <div className="absolute right-0 top-12 z-50 w-[360px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-white/10 bg-[#1f1e30] shadow-2xl">
            {/* HEADER */}
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Notifikasi
                </h3>

                <p className="mt-1 text-xs text-gray-400">
                  {unreadCount > 0
                    ? `${unreadCount} notifikasi belum dibaca`
                    : "Semua notifikasi sudah dibaca"}
                </p>
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllAsRead}
                  className="text-xs font-medium text-[#B7FE1A] transition-colors hover:text-white"
                >
                  Tandai semua dibaca
                </button>
              )}
            </div>

            {/* DAFTAR NOTIFIKASI */}
            <div className="max-h-[420px] overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <span className="material-symbols-rounded mb-3 text-[40px] text-gray-500">
                    notifications_off
                  </span>

                  <p className="text-sm font-medium text-white">
                    Belum ada notifikasi
                  </p>

                  <p className="mt-1 text-xs text-gray-400">
                    Notifikasi akan muncul di sini.
                  </p>
                </div>
              ) : (
                notifications.slice(0, 3).map((notification) => (
                  <div
                    key={notification.id}
                    className={`flex items-start gap-2 border-b border-white/5 px-5 transition-colors hover:bg-white/5 ${
                      !notification.read_at ? "bg-white/[0.03]" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        handleNotificationClick(notification)
                      }
                      className="flex min-w-0 flex-1 gap-3 py-4 text-left"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#B7FE1A]/10">
                        <span className="material-symbols-rounded text-[22px] text-[#B7FE1A]">
                          {getNotificationIcon(notification.type)}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-white">
                            {notification.title}
                          </p>

                          {!notification.read_at && (
                            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-500" />
                          )}
                        </div>

                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-gray-400">
                          {notification.message}
                        </p>

                        <p className="mt-2 text-[11px] text-gray-500">
                          {formatDate(notification.created_at)}
                        </p>
                      </div>
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* FOOTER */}
            <div className="border-t border-white/10 px-6 py-3">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  router.push("/dashboard/notifications");
                }}
                className="w-full text-center text-xs font-medium text-[#B7FE1A] transition-colors hover:text-white"
              >
                Lihat semua notifikasi
              </button>
            </div>
          </div>
        </>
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
