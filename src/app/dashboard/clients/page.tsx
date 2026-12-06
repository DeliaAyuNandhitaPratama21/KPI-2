import { requireRole } from "../../auth/role-guard";
import ClientsClient from "./ClientsClient";

type ClientsPageProps = {
  searchParams: Promise<{
    search?: string;
    created?: string;
    updated?: string;
  }>;
};

export default async function ClientsPage({
  searchParams,
}: ClientsPageProps) {
  const profile = await requireRole(["Admin"]);
  const params = await searchParams;

  return (
    <ClientsClient
      canDelete={profile.role === "Admin"}
      initialSearch={params.search?.trim() || ""}
      created={params.created === "1"}
      updated={params.updated === "1"}
    />
  );
}