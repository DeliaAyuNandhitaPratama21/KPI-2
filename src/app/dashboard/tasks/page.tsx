
import { redirect } from "next/navigation";
import { getCurrentProfile } from "../../../lib/supabase/current-profile";
import TasksClient from "./TasksClient";

export default async function TasksPage() {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect("/login");
  }

  if (!["Admin", "Project Manager", "Staff"].includes(profile.role)) {
    redirect("/login");
  }

  return (
    <TasksClient
      isStaff={profile.role === "Staff"}
      isAdmin={profile.role === "Admin"}
      isProjectManager={profile.role === "Project Manager"}
      currentUserId={profile.id}
    />
  );
}
