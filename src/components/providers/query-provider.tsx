
"use client";

import { useState } from "react";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";

type QueryProviderProps = {
  children: React.ReactNode;
  userId: string;
};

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
            staleTime: Infinity,
            gcTime: Infinity,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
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
        maxAge: Infinity,
        buster: "enika-cache-v2",
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
