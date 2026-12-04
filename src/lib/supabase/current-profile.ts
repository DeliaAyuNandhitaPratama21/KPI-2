import { cache } from "react";
import { createClient } from "./server";

export const getCurrentProfile = cache(async () => {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getClaims();

  const userId = data?.claims?.sub;

  if (error || !userId) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("users")
    .select("id, name, email, role")
    .eq("id", userId)
    .single();

  if (profileError || !profile) {
    return null;
  }

  return profile;
});