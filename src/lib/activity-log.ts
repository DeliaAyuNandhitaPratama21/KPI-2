import { createClient } from './supabase/client'

type ActivityLogInput = {
  action: string
  description: string
  projectId?: number | string | null
  metadata?: Record<string, unknown>
}

export async function createActivityLog({
  action,
  description,
  projectId = null,
  metadata = {},
}: ActivityLogInput) {
  const supabase = createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError) {
    return { error: authError }
  }

  if (!user) {
    return {
      error: new Error('User belum login.'),
    }
  }

  const { error } = await supabase.rpc('create_activity_log', {
    p_action: action,
    p_description: description,
    p_project_id: projectId == null ? null : Number(projectId),
    p_metadata: metadata,
  })

  return { error }
}