import { NextRequest, NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase/server";
import { createAdminClient } from "../../../../lib/supabase/admin";

const ROLES = ["Admin", "Project Manager", "Staff"];

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();

    const id = String(body.id ?? "").trim();
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim();
    const role = String(body.role ?? "").trim();

    if (!id || !name || !email || !role) {
      return NextResponse.json(
        { error: "ID, nama, email, dan role wajib diisi." },
        { status: 400 }
      );
    }

    if (!ROLES.includes(role)) {
      return NextResponse.json(
        { error: "Role tidak valid." },
        { status: 400 }
      );
    }

    // Memverifikasi pengguna yang sedang login
    const supabase = await createClient();
    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !authData.user) {
      return NextResponse.json(
        { error: "Sesi login tidak valid." },
        { status: 401 }
      );
    }

    const currentUserId = authData.user.id;

    // Memverifikasi role Admin
    const { data: currentProfile, error: profileError } = await supabase
      .from("users")
      .select("role")
      .eq("id", currentUserId)
      .single();

    if (profileError || currentProfile?.role !== "Admin") {
      return NextResponse.json(
        { error: "Akses ditolak. Hanya Admin." },
        { status: 403 }
      );
    }

    // Admin tidak boleh mengedit akunnya sendiri
    if (id === currentUserId) {
      return NextResponse.json(
        { error: "Admin tidak dapat mengedit akunnya sendiri." },
        { status: 403 }
      );
    }

    const admin = createAdminClient();

    // Mengambil data user lama
    const { data: oldUser, error: oldUserError } = await admin
      .from("users")
      .select("id, name, email, role")
      .eq("id", id)
      .single();

    if (oldUserError || !oldUser) {
      return NextResponse.json(
        { error: "Pengguna tidak ditemukan." },
        { status: 404 }
      );
    }

    // Memperbarui Supabase Auth
    const { error: authUpdateError } =
      await admin.auth.admin.updateUserById(id, {
        email,
        email_confirm: true,
        user_metadata: {
          name,
        },
      });

    if (authUpdateError) {
      return NextResponse.json(
        { error: authUpdateError.message },
        { status: 400 }
      );
    }

    // Memperbarui public.users
    const { data: updatedUser, error: dbUpdateError } = await admin
      .from("users")
      .update({
        name,
        email,
        role,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("id, name, email, role")
      .single();

    if (dbUpdateError || !updatedUser) {
      return NextResponse.json(
        {
          error:
            dbUpdateError?.message ||
            "Gagal memperbarui data pengguna.",
        },
        { status: 500 }
      );
    }

    // Mencatat aktivitas
    const { error: logError } = await admin
      .from("activity_logs")
      .insert({
        user_id: currentUserId,
        action: "UPDATE_USER_ROLE",
        description: `Mengubah data user "${updatedUser.name || updatedUser.email}"`,
        metadata: {
          user_id: updatedUser.id,
          old_name: oldUser.name,
          new_name: updatedUser.name,
          old_email: oldUser.email,
          new_email: updatedUser.email,
          old_role: oldUser.role,
          new_role: updatedUser.role,
        },
      });

    if (logError) {
      console.error("Activity log error:", logError);
    }

    return NextResponse.json({
      success: true,
      user: updatedUser,
    });
  } catch (error) {
    console.error("Edit user API error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server." },
      { status: 500 }
    );
  }
}