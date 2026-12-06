
import { redirect } from "next/navigation";
import { requireRole } from "../../../auth/role-guard";
import { createClient } from "../../../../lib/supabase/server";
import ArchivedClientsClient from "./ArchivedClientsClient";

type ArchivedClientsPageProps = {
  searchParams: Promise<{
    search?: string;
    success?: string;
  }>;
};

export default async function ArchivedClientsPage({
  searchParams,
}: ArchivedClientsPageProps) {
  const profile = await requireRole(["Admin"]);
  const params = await searchParams;

  const search = (params.search ?? "").trim();
  const restored = params.success === "restored";

  async function restoreClient(formData: FormData) {
    "use server";

    const profile = await requireRole(["Admin"]);

    if (profile.role !== "Admin") {
      redirect("/dashboard/clients/archive");
    }

    const clientId = Number(formData.get("client_id"));

    if (!Number.isInteger(clientId) || clientId <= 0) {
      redirect("/dashboard/clients/archive");
    }

    const supabase = await createClient();

    const { error } = await supabase.rpc(
      "restore_client_with_projects",
      {
        p_client_id: clientId,
      },
    );

    if (error) {
      console.error("Gagal memulihkan klien:", error);
      redirect("/dashboard/clients/archive?error=restore");
    }

    redirect("/dashboard/clients/archive?success=restored");
  }

  return (
    <ArchivedClientsClient
      isAdmin={profile.role === "Admin"}
      initialSearch={search}
      restored={restored}
      restoreClient={restoreClient}
    />
  );
}
