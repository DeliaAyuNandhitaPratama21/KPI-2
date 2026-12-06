import { requireRole } from "../../auth/role-guard";
import ProjectsClient from "./ProjectsClient";

type ProjectsPageProps = {
  searchParams: Promise<{
    search?: string;
  }>;
};

export default async function ProjectsPage({
  searchParams,
}: ProjectsPageProps) {
  // Validasi tetap dilakukan di server. RLS Supabase tetap menjadi
  // lapisan pembatasan akses untuk query yang dijalankan dari browser.
  const profile = await requireRole(["Admin", "Project Manager", "Staff"]);
  const params = await searchParams;

  return (
    <ProjectsClient
      profile={{
        id: profile.id,
        name: profile.name,
        role: profile.role,
      }}
      initialSearch={params.search?.trim() ?? ""}
    />
  );
}
