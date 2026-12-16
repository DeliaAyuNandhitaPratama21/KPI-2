import { createClient } from "./supabase/client";

type ActivityLogInput = {
  action: string;
  description: string;
  projectId?: number | string | null;
  metadata?: Record<string, unknown>;
};

export async function createActivityLog({
  action,
  description,
  projectId = null,
  metadata = {},
}: ActivityLogInput) {
  const supabase = createClient();

  // Ambil informasi user yang sedang login
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  console.log("ACTIVITY LOG DEBUG:", {
    userId: user?.id ?? null,
    userEmail: user?.email ?? null,
    userError: userError?.message ?? null,
    action,
    projectId,
  });

  // Panggil RPC untuk membuat activity log
  const { error } = await supabase.rpc("create_activity_log", {
    p_action: action,
    p_description: description,
    p_project_id: projectId == null ? null : Number(projectId),
    p_metadata: metadata,
  });

  if (error) {
    console.error("CREATE ACTIVITY LOG ERROR:", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
      action,
      projectId,
    });
  }

  return { error };
}