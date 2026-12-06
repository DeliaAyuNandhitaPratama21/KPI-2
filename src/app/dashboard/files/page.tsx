import { requireRole } from "../../auth/role-guard";
import FilesClient from "./FilesClient";

export default async function FilesPage() {
  const profile = await requireRole(["Admin", "Project Manager", "Staff"]);

  return (
    <FilesClient
      initialRole={profile.role}
      userId={profile.id}
    />
  );
}