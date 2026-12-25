
import { redirect } from "next/navigation";
import { createClient } from "../../../../lib/supabase/server";
import { requireRole } from "../../../auth/role-guard";
import ArchivedProjectsClient from "./ArchivedProjectsClient";

type ArchivedProjectsPageProps = {
  searchParams: Promise<{
    search?: string;
  }>;
};

export default async function ArchivedProjectsPage({
  searchParams,
}: ArchivedProjectsPageProps) {
  await requireRole(["Admin"]);

  const supabase = await createClient();

  const params = await searchParams;
  const search = (params.search ?? "").trim();

  const { data: projects, error } = await supabase
    .from("projects")
    .select(
      `
      id,
      project_name,
      project_type,
      deadline,
      archived_by_client,
      created_at,
      clients (
        company_name,
        status
      )
    `,
    )
    .eq("is_archived", true)
    .order("updated_at", {
      ascending: false,
    });

  if (error) {
    console.error("Gagal mengambil data arsip proyek:", error);

    return (
      <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
        <div className="max-w-4xl rounded-2xl border border-red-200 bg-white p-5 text-sm text-red-600 shadow-[0_2px_10px_rgba(31,30,48,0.04)]">
          Data arsip proyek gagal dimuat. Silakan muat ulang halaman.
        </div>
      </main>
    );
  }

  // FILTER PENCARIAN DI SERVER
  const keyword = search.toLowerCase();

  const filteredProjects = (projects ?? []).filter((project) => {
    const clientRelation = project.clients;

    const client = Array.isArray(clientRelation)
      ? clientRelation[0]
      : clientRelation;

    const projectName = project.project_name?.toLowerCase() ?? "";
    const projectType = project.project_type?.toLowerCase() ?? "";
    const clientName = client?.company_name?.toLowerCase() ?? "";

    return (
      !keyword ||
      projectName.includes(keyword) ||
      projectType.includes(keyword) ||
      clientName.includes(keyword)
    );
  });

  // FUNGSI RESTORE PROYEK
  async function restoreProject(formData: FormData) {
    "use server";

    // Restore hanya dapat dilakukan Admin.
    await requireRole(["Admin"]);

    const rawProjectId = formData.get("projectId");
    const projectId = Number(rawProjectId);

    if (
      typeof rawProjectId !== "string" ||
      !Number.isInteger(projectId) ||
      projectId <= 0
    ) {
      throw new Error("ID proyek tidak valid.");
    }

    const supabase = await createClient();

    // Ambil data proyek sebelum dipulihkan.
    const { data: project, error: projectError } = await supabase
      .from("projects")
      .select("id, project_name, client_id, archived_by_client")
      .eq("id", projectId)
      .eq("is_archived", true)
      .maybeSingle();

    if (projectError) {
      console.error("Gagal mengambil proyek untuk dipulihkan:", {
        projectId,
        message: projectError.message,
        code: projectError.code,
        details: projectError.details,
        hint: projectError.hint,
      });

      throw new Error(
        `Gagal mengambil data proyek. ${projectError.message}`,
      );
    }

    if (!project) {
      console.error("Proyek tidak ditemukan untuk proses restore:", {
        projectId,
      });

      throw new Error(
        "Proyek tidak ditemukan, sudah aktif, atau tidak dapat diakses.",
      );
    }

    // Periksa status klien secara terpisah.
    if (project.client_id) {
      const { data: client, error: clientError } = await supabase
        .from("clients")
        .select("status")
        .eq("id", project.client_id)
        .maybeSingle();

      if (clientError) {
        console.error("Gagal memeriksa status klien:", {
          projectId,
          clientId: project.client_id,
          message: clientError.message,
          code: clientError.code,
          details: clientError.details,
        });

        throw new Error(
          `Gagal memeriksa status klien. ${clientError.message}`,
        );
      }

      if (!client) {
        throw new Error(
          "Data klien proyek tidak ditemukan. Periksa data relasi klien terlebih dahulu.",
        );
      }

      if (client.status === "Archived") {
        throw new Error(
          "Klien masih diarsipkan. Aktifkan kembali klien terlebih dahulu.",
        );
      }
    }

    // Proyek yang diarsipkan bersama klien harus dipulihkan
    // melalui halaman Arsip Klien.
    if (project.archived_by_client) {
      throw new Error(
        "Proyek ini diarsipkan bersama klien. Aktifkan kembali klien melalui halaman Arsip Klien untuk mengaktifkan proyek ini.",
      );
    }

    // Pulihkan proyek.
    const { data: restoredProject, error: updateError } = await supabase
      .from("projects")
      .update({
        is_archived: false,
        archived_by_client: false,
        updated_at: new Date().toISOString(),
      })
      .eq("id", projectId)
      .eq("is_archived", true)
      .eq("archived_by_client", false)
      .select("id")
      .maybeSingle();

    if (updateError) {
      console.error("Gagal memulihkan proyek:", {
        projectId,
        message: updateError.message,
        code: updateError.code,
        details: updateError.details,
        hint: updateError.hint,
      });

      throw new Error(
        `Gagal memulihkan proyek. ${updateError.message}`,
      );
    }

    if (!restoredProject) {
      console.error(
        "Proyek tidak berhasil dipulihkan. Tidak ada baris yang diperbarui:",
        { projectId },
      );

      throw new Error(
        "Proyek tidak berhasil dipulihkan. Status arsip mungkin sudah berubah atau izin akses tidak mencukupi.",
      );
    }

    // Catat aktivitas pemulihan proyek.
    // Pencatatan bersifat best-effort agar kegagalan log
    // tidak membatalkan proses pemulihan.
    try {
      const projectName = project.project_name || "Tanpa Nama";

      const { error: logError } = await supabase.rpc(
        "create_activity_log",
        {
          p_action: "RESTORE_PROJECT",
          p_description: `Memulihkan proyek "${projectName}" beserta seluruh data terkait.`,
          p_project_id: project.id,
          p_metadata: {
            project_id: project.id,
            project_name: projectName,
            client_id: project.client_id,
            old_status: "Archived",
            new_status: "Active",
          },
        },
      );

      if (logError) {
        console.error("Gagal mencatat aktivitas pemulihan proyek:", {
          projectId,
          message: logError.message,
          code: logError.code,
          details: logError.details,
        });
      }
    } catch (logError) {
      console.error(
        "Gagal mencatat aktivitas pemulihan proyek:",
        logError,
      );
    }

    // Tetap di halaman arsip agar notifikasi berhasil muncul.
    redirect("/dashboard/projects/archive?restored=1");
  }

  return (
    <ArchivedProjectsClient
      projects={filteredProjects}
      search={search}
      restoreProject={restoreProject}
    />
  );
}
