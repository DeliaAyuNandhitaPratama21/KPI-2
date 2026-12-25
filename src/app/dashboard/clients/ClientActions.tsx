
"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "../../../lib/supabase/client";
import { createActivityLog } from "../../../lib/activity-log";

type ClientActionsProps = {
  clientId: number;
  companyName: string;
  canManage: boolean;
  canDelete: boolean;
  canArchive: boolean;
  onDeleted: () => void;
  onArchived: () => void;
};

type DialogAction = "archive" | "delete" | null;

function getArchiveErrorMessage(message: string): string {
  const normalized = message.toLowerCase();

  if (normalized.includes("hanya admin")) {
    return "Hanya Admin yang dapat mengarsipkan klien.";
  }

  if (normalized.includes("milestone")) {
    return "Masih ada milestone yang belum selesai. Selesaikan seluruh milestone terlebih dahulu.";
  }

  if (normalized.includes("task")) {
    return "Masih ada task yang belum selesai. Selesaikan seluruh task terlebih dahulu.";
  }

  if (normalized.includes("laporan")) {
    return "Masih ada laporan yang belum disetujui. Selesaikan review terlebih dahulu.";
  }

  if (
    normalized.includes("belum selesai") ||
    normalized.includes("masih berstatus")
  ) {
    return "Masih ada proyek yang belum selesai. Selesaikan terlebih dahulu.";
  }

  if (
    normalized.includes("tidak ditemukan") ||
    normalized.includes("bukan berstatus active")
  ) {
    return "Klien tidak ditemukan atau sudah tidak aktif.";
  }

  return "Klien gagal diarsipkan. Silakan coba lagi.";
}

export default function ClientActions({
  clientId,
  companyName,
  canManage,
  canDelete,
  canArchive,
  onDeleted,
  onArchived,
}: ClientActionsProps) {
  const [deleting, setDeleting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [dialogAction, setDialogAction] = useState<DialogAction>(null);

  const isArchive = dialogAction === "archive";
  const isProcessing = archiving || deleting;

  function openDialog(action: Exclude<DialogAction, null>) {
    if (isProcessing) return;

    setErrorMessage("");
    setDialogAction(action);
  }

  async function handleArchive() {
    if (!canArchive || archiving || deleting) return;

    setArchiving(true);
    setErrorMessage("");

    try {
      const supabase = createClient();

      const { error } = await supabase.rpc(
        "archive_client_with_projects",
        {
          p_client_id: clientId,
        },
      );

      if (error) {
        if (error.code !== "P0001" && error.code !== "42501") {
          console.error("Gagal mengarsipkan klien:", error);
        }

        setErrorMessage(getArchiveErrorMessage(error.message || ""));
        return;
      }

      // Activity log bersifat best-effort.
      try {
        const { error: logError } = await createActivityLog({
          action: "ARCHIVE_CLIENT",
          description: `Mengarsipkan klien "${companyName}" beserta proyek aktifnya.`,
          metadata: {
            client_id: clientId,
            company_name: companyName,
            status: "Archived",
          },
        });

        if (logError) {
          console.error("Gagal mencatat activity log:", logError);
        }
      } catch (logError) {
        console.error("Gagal mencatat activity log:", logError);
      }

      setDialogAction(null);
      setErrorMessage("");
      onArchived();
    } catch (error) {
      console.error("Terjadi kesalahan saat mengarsipkan klien:", error);
      setErrorMessage("Terjadi kesalahan saat mengarsipkan klien.");
    } finally {
      setArchiving(false);
    }
  }

  async function handleDelete() {
    if (!canDelete || deleting || archiving) return;

    setDeleting(true);
    setErrorMessage("");

    try {
      const supabase = createClient();

      const { data, error } = await supabase
        .from("clients")
        .delete()
        .eq("id", clientId)
        .select("id, company_name")
        .maybeSingle();

      if (error) {
        if (error.code !== "P0001" && error.code !== "42501") {
          console.error("Gagal menghapus klien:", {
            message: error.message,
            code: error.code,
            details: error.details,
            hint: error.hint,
          });
        }

        const message = error.message?.toLowerCase() ?? "";

        if (
          message.includes("hanya admin") ||
          message.includes("project manager")
        ) {
          setErrorMessage(
            "Hanya Admin dan Project Manager yang dapat menghapus klien.",
          );
        } else if (error.code === "P0001") {
          setErrorMessage(
            error.message?.trim() ||
              "Klien tidak dapat dihapus. Periksa aturan penghapusan di database.",
          );
        } else if (error.code === "42501") {
          setErrorMessage(
            "Kamu tidak memiliki izin untuk menghapus klien.",
          );
        } else {
          setErrorMessage("Klien gagal dihapus. Silakan coba lagi.");
        }

        return;
      }

      if (!data) {
        setErrorMessage(
          "Klien tidak ditemukan atau kamu tidak memiliki izin untuk menghapusnya.",
        );
        return;
      }

      // Activity log bersifat best-effort.
      try {
        const { error: logError } = await createActivityLog({
          action: "DELETE_CLIENT",
          description: `Menghapus klien "${data.company_name}".`,
          metadata: {
            client_id: data.id,
            company_name: data.company_name,
          },
        });

        if (logError) {
          console.error("Gagal mencatat activity log:", logError);
        }
      } catch (logError) {
        console.error("Gagal mencatat activity log:", logError);
      }

      setDialogAction(null);
      setErrorMessage("");
      onDeleted();
    } catch (error) {
      console.error("Terjadi kesalahan saat menghapus klien:", error);
      setErrorMessage("Terjadi kesalahan saat menghapus klien.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="flex flex-col items-start gap-2">
        <div className="flex items-center gap-3">
          {/* EDIT */}
          {canManage && (
            <Link
              href={`/dashboard/clients/${clientId}/edit`}
              className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#65A30D] bg-[#f1ffcc] px-3 py-1.5 text-sm font-normal text-[#65A30D] transition-colors hover:bg-[#e7f7b8]"
            >
              Edit
            </Link>
          )}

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
                {isArchive ? "archive" : "delete"}
              </span>
            </div>

            {/* JUDUL DAN DESKRIPSI */}
            <div className="mt-5 text-center">
              <h2
                id="confirmation-title"
                className="text-lg font-semibold text-[#1f1e30]"
              >
                {isArchive ? "Arsipkan Klien?" : "Hapus Klien?"}
              </h2>

              <p
                id="confirmation-description"
                className="mx-auto mt-2 max-w-[300px] text-center text-sm leading-6 text-[#777777] [text-wrap:balance]"
              >
                {isArchive ? (
                  <>
                    Apakah kamu yakin ingin mengarsipkan klien{" "}
                    <span className="font-semibold text-[#1f1e30]">
                      {companyName}
                    </span>
                    ? Klien dan proyek aktifnya tidak lagi ditampilkan dalam
                    daftar aktif dan dapat dipulihkan kembali.
                  </>
                ) : (
                  <>
                    Apakah kamu yakin ingin menghapus klien{" "}
                    <span className="font-semibold text-[#1f1e30]">
                      {companyName}
                    </span>
                    ? Data klien dan data terkait akan dihapus secara permanen.
                    Tindakan ini tidak dapat dibatalkan.
                  </>
                )}
              </p>

              {/* ERROR */}
              {errorMessage && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-left text-xs leading-5 text-red-600"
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
