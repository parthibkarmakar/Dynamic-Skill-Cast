
export type UserRole = "student" | "recruiter" | "college";

export type AccountStatus =
  | "approved"
  | "pending"
  | "rejected"
  | "suspended";

export function dashboardPath(role: string) {
  if (role === "recruiter") return "/recruiter/dashboard";
  if (role === "college") return "/college/dashboard";
  return "/student/dashboard";
}

export function roleLabel(role: string) {
  if (role === "college") return "College / TPO";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export async function getCurrentProfile(supabase: any) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { user: null, profile: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return { user, profile };
}
