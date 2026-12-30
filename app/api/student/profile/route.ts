
import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  createSupabaseAdminClient,
} from "@/lib/supabase-server";

const cleanText = (value: unknown, maxLength: number) => {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
};

export async function PATCH(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in to update your profile." },
        { status: 401 }
      );
    }

    if (!user.email_confirmed_at) {
      return NextResponse.json(
        { error: "Please verify your email first." },
        { status: 403 }
      );
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role,account_status,is_suspended")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;

    if (
      !profile ||
      profile.role !== "student" ||
      profile.account_status !== "approved" ||
      profile.is_suspended
    ) {
      return NextResponse.json(
        { error: "An approved, active student account is required." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const fullName = cleanText(body.fullName, 100);
    const headline = cleanText(body.headline, 160);

    const institutionName = cleanText(body.institutionName, 180);
    const degree = cleanText(body.degree, 120);
    const department = cleanText(body.department, 120);
    const universityRollNumber = cleanText(
      body.universityRollNumber,
      80
    );
    const registrationNumber = cleanText(
      body.registrationNumber,
      80
    );

    const graduationYear =
      body.graduationYear === "" ||
      body.graduationYear === null ||
      body.graduationYear === undefined
        ? null
        : Number(body.graduationYear);

    if (!fullName) {
      return NextResponse.json(
        { error: "Full name is required." },
        { status: 400 }
      );
    }

    if (
      graduationYear !== null &&
      (!Number.isInteger(graduationYear) ||
        graduationYear < 2000 ||
        graduationYear > 2100)
    ) {
      return NextResponse.json(
        { error: "Enter a valid graduation year." },
        { status: 400 }
      );
    }

    // Update the student's public/basic profile fields.
    const { error: updateProfileError } = await supabase
      .from("profiles")
      .update({
        full_name: fullName,
        headline: headline || null,
      })
      .eq("id", user.id);

    if (updateProfileError) throw updateProfileError;

    // Academic details remain private and are updated server-side.
    const admin = createSupabaseAdminClient();

    const { error: academicError } = await admin
      .from("student_academic_profiles")
      .upsert(
        {
          user_id: user.id,
          institution_name: institutionName,
          degree,
          department,
          university_roll_number: universityRollNumber,
          registration_number: registrationNumber,
          graduation_year: graduationYear,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

    if (academicError) throw academicError;

    return NextResponse.json({
      success: true,
      message: "Your profile has been updated successfully.",
    });
  } catch (error) {
    console.error("Student profile update failed:", error);

    return NextResponse.json(
      { error: "Could not update your profile. Please try again." },
      { status: 500 }
    );
  }
}
