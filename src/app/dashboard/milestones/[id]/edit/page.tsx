import { notFound } from "next/navigation";
import { requireRole } from "../../../../auth/role-guard";
import EditMilestoneClient from "./EditMilestoneClient";

type EditMilestonePageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditMilestonePage({
  params,
}: EditMilestonePageProps) {
  const profile = await requireRole(["Admin", "Project Manager"]);
  const { id } = await params;

  if (!id) notFound();

  return (
    <EditMilestoneClient
      milestoneId={id}
      currentUserId={profile.id}
      userRole={profile.role as "Admin" | "Project Manager"}
    />
  );
}