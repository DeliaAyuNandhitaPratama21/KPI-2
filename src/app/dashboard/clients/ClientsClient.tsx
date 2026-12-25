
"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { createClient } from "../../../lib/supabase/client";
import ClientActions from "./ClientActions";

type Client = {
  id: number | string;
  company_name: string | null;
  contact_person: string | null;
  whatsapp: string | null;
  email: string | null;
};

type ClientsClientProps = {
  canManage: boolean;
  canDelete: boolean;
  initialSearch: string;
  created: boolean;
  updated: boolean;
};

const TEXT = {
  primary: "text-sm font-medium text-[#1f1e30]",
  secondary: "text-sm text-[#555563]",

  primaryButton:
    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-4 text-sm font-[500] text-[#1f1e30] transition-colors hover:bg-[#a8ed12] sm:w-[130px]",

  secondaryButton:
    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1f1e30] px-4 text-sm font-[500] text-white transition-colors hover:bg-[#333247] sm:w-[130px]",
};

async function fetchClients(search: string): Promise<Client[]> {
  const supabase = createClient();

  let query = supabase
    .from("clients")
    .select("id, company_name, contact_person, whatsapp, email")
    .eq("status", "Active");

  if (search) {
    const keyword = search.replace(/[,%()]/g, "").trim();

    if (keyword) {
      query = query.or(
        [
          `company_name.ilike.%${keyword}%`,
          `contact_person.ilike.%${keyword}%`,
          `whatsapp.ilike.%${keyword}%`,
          `email.ilike.%${keyword}%`,
        ].join(","),
      );
    }
  }

  const { data, error } = await query.order("created_at", {
    ascending: false,
  });

  if (error) {
    console.error("Gagal mengambil data klien:", error);
    throw new Error("Data klien gagal dimuat. Silakan coba lagi.");
  }

  return data ?? [];
}

export default function ClientsClient({
  canManage,
  canDelete,
  initialSearch,
  created,
  updated,
}: ClientsClientProps) {
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);

  const [success, setSuccess] = useState("");
  const [awaitingRemovedClientId, setAwaitingRemovedClientId] = useState<
    string | null
  >(null);
  const [pendingSuccessMessage, setPendingSuccessMessage] = useState("");
  const [hiddenClientIds, setHiddenClientIds] = useState<string[]>([]);

  // Mengambil data klien sekaligus menyimpannya di cache browser.
  const {
    data: clients = [],
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["clients", search],
    queryFn: () => fetchClients(search),
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
  });

  // Memoize daftar klien dan gunakan Set agar pengecekan ID lebih efisien.
  const visibleClients = useMemo(() => {
    if (hiddenClientIds.length === 0) return clients;

    const hiddenIds = new Set(hiddenClientIds);

    return clients.filter((client) => !hiddenIds.has(String(client.id)));
  }, [clients, hiddenClientIds]);

  // Notifikasi otomatis hilang setelah 3 detik.
  useEffect(() => {
    if (!success) return;

    const timeout = setTimeout(() => {
      setSuccess("");
    }, 3000);

    return () => clearTimeout(timeout);
  }, [success]);

  // Notifikasi tambah/edit dan perbarui cache setelah perubahan data.
  useEffect(() => {
    if (!created && !updated) return;

    let completed = false;
    let fallbackTimeout: ReturnType<typeof setTimeout> | undefined;

    const showNotification = () => {
      if (completed) return;
      completed = true;

      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);

      setSuccess(
        created ? "Klien berhasil ditambahkan." : "Klien berhasil diperbarui.",
      );

      queryClient.invalidateQueries({
        queryKey: ["clients"],
      });

      const params = new URLSearchParams(window.location.search);
      params.delete("created");
      params.delete("updated");

      const queryString = params.toString();
      const url = queryString
        ? `${window.location.pathname}?${queryString}`
        : window.location.pathname;

      window.history.replaceState(window.history.state, "", url);
    };

    if (window.scrollY <= 0) {
      showNotification();
    } else {
      window.addEventListener("scrollend", showNotification, {
        once: true,
      });

      window.scrollTo({ top: 0, behavior: "smooth" });

      fallbackTimeout = setTimeout(showNotification, 3000);
    }

    return () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);
    };
  }, [created, updated, queryClient]);

  // Tunggu sampai data terbaru tidak lagi memuat klien yang dihapus/diarsipkan.
  useEffect(() => {
    if (!awaitingRemovedClientId) return;

    const clientStillExists = clients.some(
      (client) => String(client.id) === awaitingRemovedClientId,
    );

    if (clientStillExists) return;

    let fallbackTimeout: ReturnType<typeof setTimeout> | undefined;

    const showNotification = () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);

      setSuccess(pendingSuccessMessage || "Klien berhasil dihapus.");

      setAwaitingRemovedClientId(null);
      setPendingSuccessMessage("");

      setHiddenClientIds((current) =>
        current.filter((id) => id !== awaitingRemovedClientId),
      );
    };

    if (window.scrollY <= 0) {
      showNotification();
      return;
    }

    window.addEventListener("scrollend", showNotification, {
      once: true,
    });

    window.scrollTo({ top: 0, behavior: "smooth" });

    fallbackTimeout = setTimeout(showNotification, 3000);

    return () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);
    };
  }, [clients, awaitingRemovedClientId, pendingSuccessMessage]);

  // Sinkronkan input pencarian ketika nilai pencarian berubah.
  useEffect(() => {
    setSearchInput(initialSearch);
    setSearch(initialSearch);
  }, [initialSearch]);

  // Sinkronkan pencarian dengan URL ketika pengguna menekan tombol Back/Forward.
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const keyword = params.get("search")?.trim() || "";

      setSearchInput(keyword);
      setSearch(keyword);
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  // Pencarian otomatis dengan debounce 500 ms.
  useEffect(() => {
    const keyword = searchInput.trim();

    if (keyword === search) return;

    const timeout = setTimeout(() => {
      setSearch(keyword);

      const params = new URLSearchParams(window.location.search);

      if (keyword) {
        params.set("search", keyword);
      } else {
        params.delete("search");
      }

      const queryString = params.toString();
      const url = queryString
        ? `${window.location.pathname}?${queryString}`
        : window.location.pathname;

      window.history.replaceState(window.history.state, "", url);
    }, 500);

    return () => clearTimeout(timeout);
  }, [searchInput, search]);

  // Sembunyikan klien dari tampilan dan perbarui cache setelah dihapus/diarsipkan.
  const handleClientRemoved = (clientId: string, message: string) => {
    setHiddenClientIds((current) =>
      current.includes(clientId) ? current : [...current, clientId],
    );

    setPendingSuccessMessage(message);
    setAwaitingRemovedClientId(clientId);

    // Perbarui cache klien dan data yang berkaitan dengan proyek.
    const queryKeys = [
      ["clients"],
      ["projects"],
      ["tasks"],
      ["milestones"],
      ["files"],
      ["project_updates"],
      ["updates"],
      ["notifications"],
      ["activity_logs"],
    ];

    void Promise.all(
      queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
  };

  return (
    <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
      {/* NOTIFIKASI BERHASIL */}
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
            placeholder="Cari klien..."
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

        {/* TOMBOL AKSI */}
        <div className="flex flex-col gap-2 sm:flex-row">
          {canManage && (
            <Link
              href="/dashboard/clients/archive"
              className={TEXT.secondaryButton}
            >
              <span
                className="material-symbols-outlined inline-flex items-center justify-center leading-none"
                aria-hidden="true"
                style={{
                  fontSize: "20px",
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
              Arsip
            </Link>
          )}

          {canManage && (
            <Link href="/dashboard/clients/new" className={TEXT.primaryButton}>
              <span
                className="material-symbols-outlined inline-flex items-center justify-center leading-none"
                aria-hidden="true"
                style={{
                  fontSize: "20px",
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
                add
              </span>
              Tambah
            </Link>
          )}
        </div>
      </div>

      {/* DAFTAR KLIEN */}
      <section className="max-w-full overflow-hidden rounded-2xl border border-[#EEEEEE] bg-white shadow-[0_2px_10px_rgba(31,30,48,0.04)]">
        <div className="border-b border-[#EEEEEE] px-5 py-5 sm:px-6">
          <h2 className="text-lg font-semibold text-[#1f1e30]">
            Daftar Klien
          </h2>

          <p className="mt-1 text-sm text-[#777777]">
            {isLoading
              ? "Memuat data klien..."
              : `${visibleClients.length} klien terdaftar`}
          </p>
        </div>

        {isLoading ? (
          <div className="flex min-h-[254px] items-center justify-center px-5 py-13 text-sm text-[#777777]">
            Memuat data klien...
          </div>
        ) : isError ? (
          <div className="flex min-h-[254px] flex-col items-center justify-center px-5 py-13 text-center">
            <p className="text-sm font-medium text-red-600">
              {error instanceof Error
                ? error.message
                : "Data klien gagal dimuat. Silakan muat ulang halaman."}
            </p>

            <button
              type="button"
              onClick={() =>
                queryClient.invalidateQueries({
                  queryKey: ["clients", search],
                })
              }
              className="mt-4 text-sm font-medium text-[#65A30D] hover:text-[#4D7C0F]"
            >
              Coba lagi
            </button>
          </div>
        ) : visibleClients.length > 0 ? (
          <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-[#D6D3D1] scrollbar-track-transparent hover:scrollbar-thumb-[#A8A8A8]">
            <table className="w-full min-w-[800px]">
              <thead>
                <tr className="border-b border-[#EEEEEE] bg-[#fafaf9] text-left text-xs font-semibold uppercase tracking-wide text-[#777777]">
                  <th className="whitespace-nowrap px-7 py-4">
                    Nama Klien
                  </th>
                  <th className="whitespace-nowrap px-7 py-4">
                    Nama Kontak
                  </th>
                  <th className="whitespace-nowrap px-7 py-4">
                    Nomor WhatsApp
                  </th>
                  <th className="px-7 py-4">Email</th>
                  <th className="px-7 py-4 text-center">Tindakan</th>
                </tr>
              </thead>

              <tbody>
                {visibleClients.map((client) => (
                  <tr
                    key={client.id}
                    className="border-b border-[#EEEEEE] last:border-b-0"
                  >
                    <td
                      className={`whitespace-nowrap px-7 py-4 ${TEXT.primary}`}
                    >
                      {client.company_name || "-"}
                    </td>

                    <td className={`px-7 py-4 ${TEXT.secondary}`}>
                      {client.contact_person || "-"}
                    </td>

                    <td className={`px-7 py-4 ${TEXT.secondary}`}>
                      {client.whatsapp || "-"}
                    </td>

                    <td className={`px-7 py-4 ${TEXT.secondary}`}>
                      {client.email || "-"}
                    </td>

                    <td className="px-7 py-4">
                      <ClientActions
                        clientId={Number(client.id)}
                        companyName={client.company_name || "Klien"}
                        canManage={canManage}
                        canDelete={canDelete}
                        canArchive={canManage}
                        onDeleted={() => {
                          handleClientRemoved(
                            String(client.id),
                            "Klien berhasil dihapus.",
                          );
                        }}
                        onArchived={() => {
                          handleClientRemoved(
                            String(client.id),
                            "Klien berhasil diarsipkan.",
                          );
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="min-h-[254px] flex flex-col items-center justify-center px-5 py-13 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F1FFCC]">
              <ClientIcon />
            </div>

            <h3 className="mt-4 text-sm font-semibold text-[#1f1e30]">
              {search ? "Klien Tidak Ditemukan" : "Belum Ada Klien"}
            </h3>

            <p className="mt-1 text-sm text-[#777777]">
              {search
                ? "Tidak ada klien yang sesuai dengan pencarian."
                : "Belum ada klien yang terdaftar untuk ditampilkan."}
            </p>

            {!search && canManage && (
              <Link
                href="/dashboard/clients/new"
                className="mt-5 inline-flex items-center justify-center whitespace-nowrap text-sm font-medium text-[#65A30D] transition-colors hover:text-[#4D7C0F]"
              >
                Tambah Klien Pertama
              </Link>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

function ClientIcon() {
  return (
    <span
      className="material-symbols-outlined"
      aria-hidden="true"
      style={{
        fontSize: "22px",
        color: "#1f1e30",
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
      business
    </span>
  );
}
