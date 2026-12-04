import { redirect } from "next/navigation";
import { getCurrentProfile } from "../../lib/supabase/current-profile";

export async function requireRole(allowedRoles: string[]) {
  const profile = await getCurrentProfile();

  if (!profile) {
    redirect("/login");
  }

  if (!allowedRoles.includes(profile.role)) {
    redirect("/dashboard");
  }

  return profile;
}