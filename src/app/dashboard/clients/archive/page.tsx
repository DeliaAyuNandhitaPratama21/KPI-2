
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

    // Ambil nama klien sebelum proses pemulihan.
    const { data: client, error: clientError } = await supabase
      .from("clients")
      .select("company_name")
      .eq("id", clientId)
      .single();

    if (clientError || !client) {
      console.error("Gagal mengambil data klien:", clientError);
      redirect("/dashboard/clients/archive?error=restore");
    }

    // Pulihkan klien beserta proyek yang diarsipkan otomatis.
    const { error: restoreError } = await supabase.rpc(
      "restore_client_with_projects",
      {
        p_client_id: clientId,
      },
    );

    if (restoreError) {
      console.error("Gagal memulihkan klien:", restoreError);
      redirect("/dashboard/clients/archive?error=restore");
    }

    // Catat aktivitas pemulihan klien.
    const clientName = client.company_name || "Tanpa Nama";

    const { error: logError } = await supabase.rpc(
      "create_activity_log",
      {
        p_action: "RESTORE_CLIENT",
        p_description: `Memulihkan klien "${clientName}" beserta proyek yang diarsipkan secara otomatis.`,
        p_project_id: null,
        p_metadata: {
          client_id: clientId,
          client_name: clientName,
          old_status: "Archived",
          new_status: "Active",
        },
      },
    );

    if (logError) {
      console.error(
        "Gagal mencatat Activity Log pemulihan klien:",
        logError,
      );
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
