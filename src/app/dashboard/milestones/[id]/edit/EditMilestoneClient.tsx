"use client";

import {
  useEffect,
  useState,
  type FormEvent,
  type SelectHTMLAttributes,
} from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "../../../../../lib/supabase/client";

type MilestoneData = {
  id: string;
  project_id: string;
  name: string;
  description: string | null;
  status: string | null;
  sort_order: number | null;
  client_visible: boolean | null;
};

const TEXT = {
  label: "block text-sm font-medium text-[#1f1e30]",

  input:
    "h-[54px] w-full rounded-xl border border-[#EEEEEE] bg-white px-4 text-sm text-[#1f1e30] outline-none transition-colors placeholder:text-[#999999] focus:border-[#1f1e30] disabled:cursor-not-allowed disabled:opacity-50",

  textarea:
    "w-full resize-y rounded-xl border border-[#EEEEEE] bg-white px-4 py-3 text-sm leading-6 text-[#1f1e30] outline-none transition-colors placeholder:text-[#999999] focus:border-[#1f1e30] disabled:cursor-not-allowed disabled:opacity-50",

  primaryButton:
    "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-4 text-sm font-[500] text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]",

  secondaryButton:
    "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1f1e30] px-4 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]",
};

const fieldClass = "flex flex-col gap-2";


const formClass =
  "flex max-w-5xl flex-col gap-6 rounded-2xl border border-[#EEEEEE] bg-white p-5 shadow-[0_2px_10px_rgba(31,30,48,0.04)] sm:p-8";

// TOMBOL KEMBALI
function BackLink() {
  return (
    <div className="mb-6">
      <Link
        href="/dashboard/milestones"
        className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#65A30D] transition-colors hover:text-[#4D7C0F]"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m15 18-6-6 6-6" />
        </svg>
        Kembali
      </Link>
    </div>
  );
}

// IKON PANAH DROPDOWN
function SelectArrow() {
  return (
    <svg
      className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#777777]"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

// DROPDOWN CUSTOM
function CustomSelect({
  children,
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative w-full">
      <select
        {...props}
        className={`${TEXT.input} appearance-none pr-12 ${className}`}
      >
        {children}
      </select>

      <SelectArrow />
    </div>
  );
}

type EditMilestoneClientProps = {
  milestoneId: string;
  currentUserId: string;
  userRole: "Admin" | "Project Manager";
};

export default function EditMilestoneClient({
  milestoneId,
  currentUserId,
  userRole,
}: EditMilestoneClientProps) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [status, setStatus] = useState("Pending");
  const [initialStatus, setInitialStatus] = useState("Pending");
  const [projectName, setProjectName] = useState("");
  const [projectId, setProjectId] = useState("");
  const [milestoneName, setMilestoneName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const milestoneQuery = useQuery<MilestoneData>({
    queryKey: ["milestone", currentUserId, milestoneId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("milestones")
        .select("id, project_id, name, description, status")
        .eq("id", milestoneId)
        .single();

      if (error) throw error;
      return data as MilestoneData;
    },
    staleTime: 0,
    gcTime: Infinity,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    retry: 1,
  });

  useEffect(() => {
    const milestone = milestoneQuery.data;
    if (!milestone) return;

    let active = true;

    async function loadProject(currentMilestone: MilestoneData) {
      const { data, error } = await supabase
        .from("projects")
        .select("id, project_name, pic_id")
        .eq("id", currentMilestone.project_id)
        .eq("is_archived", false)
        .maybeSingle();

      if (!active) return;

      if (error || !data) {
        setError("Proyek tidak ditemukan atau kamu tidak memiliki akses.");
        return;
      }

      if (userRole === "Project Manager" && data.pic_id !== currentUserId) {
        setError("Kamu hanya dapat mengubah status milestone pada proyek yang menjadi tanggung jawabmu.");
        return;
      }

      setProjectId(String(data.id));
      setProjectName(data.project_name);
      setMilestoneName(currentMilestone.name);
      setDescription(currentMilestone.description || "");
      const currentStatus = currentMilestone.status || "Pending";
      setStatus(currentStatus);
      setInitialStatus(currentStatus);
    }

    void loadProject(milestone);

    return () => {
      active = false;
    };
  }, [milestoneQuery.data, supabase, userRole, currentUserId]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || status === initialStatus || !projectId) return;

    setSaving(true);
    setError("");

    try {
      // Hanya status yang dapat diubah dari halaman ini.
      // Nama, deskripsi, proyek, urutan, deadline, dan visibilitas tidak disentuh.
      let permissionQuery = supabase
        .from("milestones")
        .select("id, project_id")
        .eq("id", milestoneId);

      const { data: existing, error: permissionError } =
        await permissionQuery.maybeSingle();

      if (permissionError || !existing) {
        throw new Error("Milestone tidak ditemukan atau kamu tidak memiliki izin.");
      }

      if (userRole === "Project Manager") {
        const { data: ownedProject, error: ownershipError } = await supabase
          .from("projects")
          .select("id")
          .eq("id", existing.project_id)
          .eq("pic_id", currentUserId)
          .eq("is_archived", false)
          .maybeSingle();

        if (ownershipError || !ownedProject) {
          throw new Error("Kamu hanya dapat mengubah status milestone pada proyek yang menjadi tanggung jawabmu.");
        }
      }

      const { data: updated, error: updateError } = await supabase
        .from("milestones")
        .update({
          status,
          updated_at: new Date().toISOString(),
        })
        .eq("id", milestoneId)
        .select("id")
        .maybeSingle();

      if (updateError) throw new Error(updateError.message);
      if (!updated) throw new Error("Status milestone tidak berhasil diperbarui. Periksa kembali izin akses.");

      router.push(
        `/dashboard/milestones?success=updated&expanded=${encodeURIComponent(projectId)}`,
      );
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memperbarui status milestone.",
      );
    } finally {
      setSaving(false);
    }
  }

  const loading = milestoneQuery.isPending || (milestoneQuery.isSuccess && !projectName && !error);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
        <BackLink />
        <div className={formClass}>
          <p className="text-sm text-[#777777]">Memuat data milestone...</p>
        </div>
      </main>
    );
  }

  if (milestoneQuery.isError || !milestoneQuery.data || error && !projectId) {
    return (
      <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
        <BackLink />
        <div role="alert" className="max-w-4xl rounded-xl border border-red-200 bg-white px-4 py-3 text-sm text-red-600">
          {error || "Data milestone tidak ditemukan atau kamu tidak memiliki akses."}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
      <BackLink />

      {error && (
        <div role="alert" className="mb-6 max-w-4xl rounded-xl border border-red-200 bg-white px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className={formClass}>
        <div className={fieldClass}>
          <label className={TEXT.label}>Proyek</label>
          <div className={`${TEXT.input} flex items-center`}>{projectName}</div>
        </div>

        <div className={fieldClass}>
          <label className={TEXT.label}>Milestone</label>
          <div className={`${TEXT.input} flex h-auto min-h-[54px] flex-col justify-center py-3`}>
            <span className="text-sm font-medium">{milestoneName}</span>
            {description && (
              <span className="mt-1 text-xs leading-5 text-[#777777]">{description}</span>
            )}
          </div>
        </div>

        <div className={fieldClass}>
          <label htmlFor="status" className={TEXT.label}>Status Milestone</label>
          <CustomSelect
            id="status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            disabled={saving}
          >
            <option value="Pending">Belum Dimulai</option>
            <option value="In Progress">Berjalan</option>
            <option value="Ditunda">Ditunda</option>
            <option value="Completed">Selesai</option>
          </CustomSelect>
        </div>

        <div className="flex w-full justify-end">
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => router.push("/dashboard/milestones")}
              disabled={saving}
              className={TEXT.secondaryButton}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || status === initialStatus || !projectId}
              className={TEXT.primaryButton}
            >
              {saving ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </div>
      </form>
    </main>
  );
}
