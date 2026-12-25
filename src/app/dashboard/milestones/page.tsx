import { requireRole } from "../../auth/role-guard";
import MilestonesClient from "./MilestonesClient";

type MilestonesPageProps = {
  searchParams: Promise<{
    search?: string;
  }>;
};

export default async function MilestonesPage({
  searchParams,
}: MilestonesPageProps) {
  const profile = await requireRole(["Admin", "Project Manager", "Staff"]);
  const params = await searchParams;

  return (
    <MilestonesClient
      search={params.search?.trim() || ""}
      isStaff={profile.role === "Staff"}
      isAdmin={profile.role === "Admin"}
      currentUserId={profile.id}
      currentUserName={profile.name || "Pengguna"}
    />
  );
}
