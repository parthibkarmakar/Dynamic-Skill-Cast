
import { redirect } from "next/navigation";
import DashboardFrame from "@/components/DashboardFrame";
import StudentProfileForm from "@/components/StudentProfileForm";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";
import { getCurrentProfile } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function StudentProfilePage() {
  const supabase = await createSupabaseServerClient();
  const { user, profile } = await getCurrentProfile(supabase);

  if (!user) redirect("/login");
  if (!profile) redirect("/signup");
  if (profile.is_suspended) redirect("/account-suspended");
  if (profile.account_status !== "approved") redirect("/pending");

  if (profile.role !== "student") {
    redirect(
      profile.role === "college"
        ? "/college/dashboard"
        : "/recruiter/dashboard"
    );
  }

  const admin = createSupabaseAdminClient();

  const { data: academic, error } = await admin
    .from("student_academic_profiles")
    .select(
      "institution_name,degree,department,university_roll_number,registration_number,graduation_year"
    )
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Student academic profile loading failed:", error);
    throw new Error("Unable to load your profile information.");
  }

  const initialData = {
    fullName: profile.full_name || "",
    headline: profile.headline || "",
    institutionName: academic?.institution_name || "",
    degree: academic?.degree || "",
    department: academic?.department || "",
    universityRollNumber: academic?.university_roll_number || "",
    registrationNumber: academic?.registration_number || "",
    graduationYear: academic?.graduation_year
      ? String(academic.graduation_year)
      : "",
  };

  return (
    <DashboardFrame
      role="student"
      name={profile.full_name || user.email || "Student"}
      email={user.email}
    >
      <div className="workspace-content">
        <div className="page-heading">
          <div>
            <span className="eyebrow">STUDENT WORKSPACE</span>
            <h1>My Profile</h1>
            <p>Manage your personal and academic information.</p>
          </div>
          <span className="status-pill">
            <i /> Profile settings
          </span>
        </div>

        <StudentProfileForm initialData={initialData} />
      </div>
    </DashboardFrame>
  );
}
