
"use client";

import { useState } from "react";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";

type QueryProviderProps = {
  children: React.ReactNode;
  userId: string;
};

const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 jam
const STALE_DURATION = 30 * 1000; // 30 detik

export default function QueryProvider({
  children,
  userId,
}: QueryProviderProps) {
  if (!userId) {
    throw new Error("QueryProvider membutuhkan userId yang valid.");
  }

  return (
    <UserQueryProvider key={userId} userId={userId}>
      {children}
    </UserQueryProvider>
  );
}

function UserQueryProvider({
  children,
  userId,
}: QueryProviderProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Data dianggap fresh selama 30 detik.
            staleTime: STALE_DURATION,

            // Cache dalam memory maksimal 24 jam.
            gcTime: CACHE_DURATION,

            // Ambil data terbaru jika query sudah stale.
            refetchOnMount: true,

            // Tidak mengambil data setiap kali tab difokuskan.
            refetchOnWindowFocus: false,

            // Perbarui data ketika koneksi kembali tersedia.
            refetchOnReconnect: true,

            // Percobaan ulang jika request gagal.
            retry: 1,
          },
        },
      }),
  );

  const [persister] = useState(() =>
    createSyncStoragePersister({
      storage:
        typeof window !== "undefined"
          ? window.localStorage
          : undefined,
      key: `ENIKA_QUERY_CACHE:${userId}`,
    }),
  );

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,

        // Cache Local Storage maksimal 24 jam.
        maxAge: CACHE_DURATION,

        // Versi baru untuk membuang cache versi sebelumnya.
        buster: "enika-cache-v3",
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
