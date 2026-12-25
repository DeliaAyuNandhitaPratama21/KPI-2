"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "../../../lib/supabase/client";
import { createActivityLog } from "../../../lib/activity-log";

export type MilestoneRow = {
  id: string;
  name: string;
  description: string | null;
  status: string | null;
  created_at: string;
  client_visible: boolean;
  projects: {
    id: string;
    project_name: string;
    pic_id: string | null;
    pic: {
      name: string | null;
      role: string | null;
    } | null;
  } | null;
};

const milestoneSelect = `
  id,
  name,
  description,
  status,
  sort_order,
  created_at,
  client_visible,
  projects!inner (
    id,
    project_name,
    pic_id,
    pic:users!projects_pic_id_fkey (
      name,
      role
    )
  )
`;

async function fetchMilestones(
  supabase: ReturnType<typeof createClient>,
  isStaff: boolean,
  currentUserId: string,
) {
  let projectIds: number[] = [];

  // Ambil proyek yang ditugaskan kepada Staff.
  if (isStaff) {
    const { data: memberships, error: membershipError } = await supabase
      .from("project_members")
      .select("project_id")
      .eq("user_id", currentUserId);

    if (membershipError) {
      throw membershipError;
    }

    projectIds = (memberships ?? []).map((item) => item.project_id);

    // Jika Staff belum memiliki proyek, kembalikan data kosong.
    if (projectIds.length === 0) {
      return {
        allMilestones: [],
        milestones: [],
      };
    }
  }

  let milestoneQuery = supabase
    .from("milestones")
    .select(milestoneSelect)
    .eq("projects.is_archived", false);

  // Batasi milestone berdasarkan proyek yang ditugaskan kepada Staff.
  if (isStaff) {
    milestoneQuery = milestoneQuery.in("project_id", projectIds);
  }

  const { data, error } = await milestoneQuery.order("sort_order", {
    ascending: true,
  });

  if (error) {
    throw error;
  }

  const allMilestones = (data ?? []) as unknown as MilestoneRow[];

  return {
    allMilestones,
    milestones: allMilestones,
  };
}

type ProjectGroup = {
  id: string;
  name: string;
  milestones: MilestoneRow[];
  allMilestones: MilestoneRow[];
  latestCreatedAt: number;
};

type Props = {
  search: string;
  isStaff: boolean;
  isAdmin: boolean;
  currentUserId: string;
  currentUserName: string;
};

const TEXT = {
  subtitle: "mt-1 text-sm text-[#777777]",
  sectionTitle: "text-lg font-semibold text-[#1f1e30]",
  button:
    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-4 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12] sm:w-[130px]",
};

function normalizeMilestoneStatus(status: string | null) {
  return status?.trim().toLowerCase() ?? "";
}

function getStatusLabel(status: string | null) {
  const normalized = normalizeMilestoneStatus(status);

  if (["completed", "complete", "done", "selesai"].includes(normalized)) {
    return "Selesai";
  }

  if (
    ["in progress", "in_progress", "berjalan", "dalam proses"].includes(
      normalized,
    )
  ) {
    return "Berjalan";
  }

  if (
    ["pending", "not started", "belum dimulai", "menunggu"].includes(normalized)
  ) {
    return "Belum Dimulai";
  }

  return status || "-";
}

function getStatusStyle(status: string | null) {
  const normalized = normalizeMilestoneStatus(status);

  if (["completed", "complete", "done", "selesai"].includes(normalized)) {
    return "bg-[#DCE8F2] text-[#1f1e30]";
  }

  if (
    ["in progress", "in_progress", "berjalan", "dalam proses"].includes(
      normalized,
    )
  ) {
    return "bg-[#E8F5C8] text-[#1f1e30]";
  }

  if (["ditunda", "postponed", "on hold"].includes(normalized)) {
    return "bg-[#feefd2] text-[#1f1e30]";
  }

  if (
    ["pending", "not started", "belum dimulai", "menunggu"].includes(normalized)
  ) {
    return "bg-[#e2def7] text-[#1f1e30]";
  }

  return "bg-[#e2def7] text-[#1f1e30]";
}

function getProjectStats(items: MilestoneRow[]) {
  const completedCount = items.filter((item) =>
    ["completed", "complete", "done", "selesai"].includes(
      normalizeMilestoneStatus(item.status),
    ),
  ).length;

  return {
    completedCount,
    progress: items.length
      ? Math.round((completedCount / items.length) * 100)
      : 0,
  };
}

function getProjectIcon() {
  return "business";
}

export default function MilestonesClient({
  search,
  isStaff,
  isAdmin,
  currentUserId,
  currentUserName,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [supabase] = useState(() => createClient());

  const [searchInput, setSearchInput] = useState(search);
  const [expandedProjects, setExpandedProjects] = useState<string[]>([]);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [visibilityTarget, setVisibilityTarget] = useState<MilestoneRow | null>(
    null,
  );
  const [success, setSuccess] = useState("");
  const [pendingSuccessMessage, setPendingSuccessMessage] = useState("");

  const normalizedSearch = search.replace(/[,%()\\]/g, "").trim();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["milestones", currentUserId, isStaff, isAdmin],
    queryFn: () => fetchMilestones(supabase, isStaff, currentUserId),
    staleTime: 0,
    gcTime: Infinity,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    retry: 1,
  });

  const allMilestones = data?.allMilestones ?? [];

  // Filter nama milestone dan nama proyek tanpa request tambahan ke Supabase.
  const milestones = useMemo(() => {
    const keyword = normalizedSearch.toLocaleLowerCase();

    if (!keyword) return allMilestones;

    return allMilestones.filter((milestone) => {
      const milestoneName = milestone.name?.toLocaleLowerCase() ?? "";
      const projectName =
        milestone.projects?.project_name?.toLocaleLowerCase() ?? "";

      return milestoneName.includes(keyword) || projectName.includes(keyword);
    });
  }, [allMilestones, normalizedSearch]);

  const hasError = isError;

  // Pulihkan dropdown proyek setelah kembali dari halaman tambah/edit.
  // ID proyek dikirim melalui parameter URL "expanded".
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const expandedProjectId = params.get("expanded");

    if (expandedProjectId) {
      setExpandedProjects((current) =>
        current.includes(expandedProjectId)
          ? current
          : [...current, expandedProjectId],
      );
      params.delete("expanded");
    }

    // Notifikasi sukses tetap dibaca dari URL seperti sebelumnya.
    const notification = params.get("success");
    const messages: Record<string, string> = {
      created: "Milestone berhasil ditambahkan.",
      updated: "Milestone berhasil diperbarui.",
      deleted: "Milestone berhasil dihapus.",
    };
    const message = notification ? messages[notification] : "";

    if (message) {
      setPendingSuccessMessage(message);

      void queryClient.invalidateQueries({
        queryKey: ["milestones", currentUserId],
      });

      params.delete("success");
    }

    // Bersihkan parameter setelah ID proyek dan notifikasi dibaca.
    const queryString = params.toString();
    const cleanUrl = queryString ? `${pathname}?${queryString}` : pathname;
    window.history.replaceState(window.history.state, "", cleanUrl);
  }, [pathname, queryClient, currentUserId]);

  // Scroll ke atas terlebih dahulu, lalu tampilkan notifikasi selama 3 detik.
  useEffect(() => {
    if (!pendingSuccessMessage) return;

    let fallbackTimeout: ReturnType<typeof setTimeout> | undefined;
    const showNotification = () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);
      setSuccess(pendingSuccessMessage);
      setPendingSuccessMessage("");
    };

    if (window.scrollY <= 0) {
      showNotification();
      return;
    }

    window.addEventListener("scrollend", showNotification, { once: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
    fallbackTimeout = setTimeout(showNotification, 3000);

    return () => {
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      window.removeEventListener("scrollend", showNotification);
    };
  }, [pendingSuccessMessage]);

  // Hilangkan notifikasi sukses secara otomatis setelah 3 detik.
  useEffect(() => {
    if (!success) return;

    const timeout = setTimeout(() => setSuccess(""), 3000);
    return () => clearTimeout(timeout);
  }, [success]);

  // Sinkronkan input ketika parameter URL berubah.
  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  // SEARCH DENGAN DEBOUNCE 500 MS; DATA DIAMBIL MELALUI REACT QUERY.
  useEffect(() => {
    const keyword = searchInput.trim();

    if (keyword === search) return;

    const timeout = setTimeout(() => {
      const params = new URLSearchParams();

      if (keyword) {
        params.set("search", keyword);
      }

      const queryString = params.toString();
      const url = queryString ? `${pathname}?${queryString}` : pathname;

      router.replace(url, { scroll: false });
    }, 500);

    return () => clearTimeout(timeout);
  }, [searchInput, search, pathname, router]);

  // KELOMPOKKAN MILESTONE BERDASARKAN PROYEK.
  // Urutan ikon selalu dihitung dari seluruh proyek, bukan hasil pencarian.
  const projects = useMemo<ProjectGroup[]>(() => {
    const grouped = new Map<string, ProjectGroup>();
    const allMilestonesByProject = new Map<string, MilestoneRow[]>();

    allMilestones.forEach((milestone) => {
      const project = milestone.projects;

      if (!project?.id) return;

      const projectId = String(project.id);

      if (!allMilestonesByProject.has(projectId)) {
        allMilestonesByProject.set(projectId, []);
      }

      allMilestonesByProject.get(projectId)!.push(milestone);
    });

    const projectOrder = Array.from(allMilestonesByProject.entries())
      .map(([id, items]) => {
        let latestCreatedAt = 0;

        for (const item of items) {
          const timestamp = Date.parse(item.created_at);
          if (!Number.isNaN(timestamp) && timestamp > latestCreatedAt) {
            latestCreatedAt = timestamp;
          }
        }

        return {
          id,
          name: items[0].projects?.project_name ?? "",
          latestCreatedAt,
        };
      })
      .sort(
        (a, b) =>
          b.latestCreatedAt - a.latestCreatedAt || a.name.localeCompare(b.name),
      );

    const latestCreatedAtByProject = new Map(
      projectOrder.map((project) => [project.id, project.latestCreatedAt]),
    );

    milestones.forEach((milestone) => {
      const project = milestone.projects;

      if (!project?.id) return;

      const projectId = String(project.id);

      if (!grouped.has(projectId)) {
        grouped.set(projectId, {
          id: projectId,
          name: project.project_name,
          milestones: [],
          allMilestones: allMilestonesByProject.get(projectId) ?? [],
          latestCreatedAt: latestCreatedAtByProject.get(projectId) ?? 0,
        });
      }

      grouped.get(projectId)!.milestones.push(milestone);
    });

    return Array.from(grouped.values()).sort(
      (a, b) =>
        b.latestCreatedAt - a.latestCreatedAt || a.name.localeCompare(b.name),
    );
  }, [milestones, allMilestones]);

  // BUKA / TUTUP DROPDOWN PROYEK.
  const toggleProject = (projectId: string) => {
    setExpandedProjects((current) =>
      current.includes(projectId)
        ? current.filter((id) => id !== projectId)
        : [...current, projectId],
    );
  };

  // BUKA POPUP KONFIRMASI VISIBILITAS MILESTONE.
  const toggleVisibility = (milestone: MilestoneRow) => {
    if (isStaff || loadingId === milestone.id) return;
    setVisibilityTarget(milestone);
  };

  // KONFIRMASI UBAH VISIBILITAS MILESTONE.
  const confirmVisibilityToggle = async () => {
    if (!visibilityTarget || isStaff || loadingId === visibilityTarget.id)
      return;

    const milestone = visibilityTarget;
    setLoadingId(milestone.id);

    try {
      const newVisibility = !milestone.client_visible;

      const { data, error } = await supabase
        .from("milestones")
        .update({ client_visible: newVisibility })
        .eq("id", milestone.id)
        .select("id")
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw new Error(
          "Milestone tidak ditemukan atau tidak memiliki izin untuk diubah.",
        );
      }

      // Catat perubahan visibilitas setelah update database berhasil.
      // Kegagalan activity log tidak membatalkan perubahan milestone.
      try {
        const projectName =
          milestone.projects?.project_name || "Proyek tanpa nama";
        const action = newVisibility
          ? "ENABLE_MILESTONE_VISIBILITY"
          : "DISABLE_MILESTONE_VISIBILITY";

        const { error: logError } = await createActivityLog({
          action,
          description: newVisibility
            ? `Mengaktifkan visibilitas milestone "${milestone.name}" pada proyek "${projectName}".`
            : `Menonaktifkan visibilitas milestone "${milestone.name}" pada proyek "${projectName}".`,
          projectId: milestone.projects?.id
            ? Number(milestone.projects.id)
            : null,
          metadata: {
            milestone_id: milestone.id,
            milestone_name: milestone.name,
            project_id: milestone.projects?.id ?? null,
            project_name: projectName,
            old_client_visible: milestone.client_visible,
            new_client_visible: newVisibility,
          },
        });

        if (logError) {
          console.error("Gagal mencatat log visibilitas milestone:", logError);
        }
      } catch (logError) {
        console.error("Gagal mencatat log visibilitas milestone:", logError);
      }

      queryClient.setQueriesData<{
        milestones: MilestoneRow[];
        allMilestones: MilestoneRow[];
      }>({ queryKey: ["milestones", currentUserId] }, (current) => {
        if (!current) return current;

        const updateVisibility = (items: MilestoneRow[]) =>
          items.map((item) =>
            item.id === milestone.id
              ? { ...item, client_visible: newVisibility }
              : item,
          );

        return {
          milestones: updateVisibility(current.milestones),
          allMilestones: updateVisibility(current.allMilestones),
        };
      });

      setVisibilityTarget(null);
      setPendingSuccessMessage(
        newVisibility
          ? "Milestone berhasil ditampilkan kepada client."
          : "Milestone berhasil disembunyikan dari client.",
      );
    } catch (error) {
      console.error("Gagal mengubah visibilitas milestone:", error);
      window.alert("Gagal mengubah visibilitas milestone.");
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
      {success && (
        <div
          role="status"
          className="mb-5 rounded-xl border border-[#D9EAB5] bg-[#F1FFCC] px-4 py-3 text-sm font-medium text-[#1f1e30]"
        >
          <span>{success}</span>
        </div>
      )}

      {/* HEADER: SEARCH DAN TOMBOL TAMBAH */}
      <div className="mb-8 mt-2 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="group flex w-full items-center gap-2 rounded-xl border border-[#EEEEEE] bg-white px-4 py-3 shadow-[0_2px_10px_rgba(31,30,48,0.04)] transition-colors focus-within:border-[#1f1e30] md:max-w-sm">
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="shrink-0 text-[#777777] transition-colors group-focus-within:text-[#1f1e30]"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>

          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Cari proyek, milestone..."
            className="w-full min-w-0 bg-transparent text-sm text-[#1f1e30] outline-none placeholder:text-[#999999] [appearance:none] [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
          />

          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput("")}
              aria-label="Hapus pencarian"
              className="flex size-5 shrink-0 cursor-pointer items-center justify-center text-[#777777] transition-colors hover:text-[#1f1e30]"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m18 6-12 12" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* DAFTAR MILESTONE */}
      <section className="max-w-full overflow-hidden rounded-2xl border border-[#EEEEEE] bg-white shadow-[0_2px_10px_rgba(31,30,48,0.04)]">
        <div className="border-b border-[#EEEEEE] px-5 py-5 sm:px-6">
          <h2 className={TEXT.sectionTitle}>Daftar Milestone</h2>

          <p className={TEXT.subtitle}>
            {hasError
              ? "Gagal memuat data milestone"
              : `${projects.reduce(
                  (total, project) => total + project.milestones.length,
                  0,
                )} milestone terdaftar`}
          </p>
        </div>

        {isLoading ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm text-[#777777]">Memuat data milestone...</p>
          </div>
        ) : hasError ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-red-600">
              Gagal memuat data milestone
            </p>

            <p className="mt-2 text-sm text-[#777777]">
              Silakan muat ulang halaman.
            </p>
          </div>
        ) : (
          <div className={projects.length > 0 ? "space-y-4 p-4" : ""}>
            {projects.length > 0 ? (
              projects.map((project) => {
                const isExpanded = expandedProjects.includes(
                  String(project.id),
                );

                // Statistik dihitung dari seluruh milestone proyek.
                const totalMilestones = project.allMilestones.length;
                const { completedCount, progress } = getProjectStats(
                  project.allMilestones,
                );

                return (
                  <section
                    key={project.id}
                    className="overflow-hidden rounded-2xl border border-[#EEEEEE] bg-white shadow-[0_2px_10px_rgba(31,30,48,0.04)]"
                  >
                    {/* HEADER DROPDOWN PROYEK */}
                    <button
                      type="button"
                      onClick={() => toggleProject(String(project.id))}
                      aria-expanded={isExpanded}
                      className="flex w-full flex-col gap-5 p-5 text-left sm:flex-row sm:items-center sm:gap-6 sm:px-6 sm:py-6"
                    >
                      {/* IDENTITAS PROYEK */}
                      <div className="flex min-w-0 flex-1 items-center gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#f1ffcc] text-[#1f1e30]">
                          <span className="material-symbols-outlined text-[26px]">
                            {getProjectIcon()}
                          </span>
                        </div>

                        <div className="min-w-0">
                          <h2 className="line-clamp-2 break-words text-sm font-semibold text-[#1f1e30]">
                            {project.name}
                          </h2>

                          <p className={TEXT.subtitle}>
                            {totalMilestones} milestone
                          </p>
                        </div>
                      </div>

                      {/* INFORMASI PROGRES, DEADLINE, DAN DROPDOWN */}
                      <div className="flex w-full flex-wrap items-center gap-5 sm:w-auto sm:flex-nowrap sm:gap-6">
                        {/* PROGRES MILESTONE */}
                        <div className="w-full min-w-0 sm:w-[230px] sm:shrink-0">
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <span className="text-xs text-[#777777]">
                              Progres milestone
                            </span>

                            <span className="whitespace-nowrap text-xs font-semibold text-[#1f1e30]">
                              {completedCount} dari {totalMilestones} selesai
                            </span>
                          </div>

                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EEEEEE]">
                            <div
                              className="h-full rounded-full bg-[#B7FE1A] transition-all"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>

                        {/* PANAH DROPDOWN */}
                        <span
                          className={`ml-auto shrink-0 text-[#777777] transition-transform ${
                            isExpanded ? "rotate-180" : ""
                          }`}
                        >
                          <ChevronIcon />
                        </span>
                      </div>
                    </button>

                    {/* ISI DROPDOWN */}
                    {isExpanded && (
                      <div className="border-t border-[#EEEEEE]">
                        <div className="w-full">
                          <table className="w-full table-fixed border-collapse text-left">
                            <colgroup>
                              <col className="w-[5%]" />
                              <col className="w-[57%]" />
                              <col className="w-[18%]" />
                              <col className="w-[20%]" />
                            </colgroup>
                            <thead>
                              <tr className="border-b border-[#EEEEEE] bg-[#fafaf9] text-xs font-medium uppercase tracking-wide text-[#777777]">
                                <th className="whitespace-nowrap px-4 py-4">
                                  No
                                </th>
                                <th className="px-4 py-4">Milestone</th>
                                <th className="whitespace-nowrap px-4 py-4">
                                  Status
                                </th>
                                <th className="whitespace-nowrap px-4 py-4">
                                  Visibilitas
                                </th>
                              </tr>
                            </thead>

                            <tbody>
                              {project.milestones.map((milestone, i) => (
                                <tr
                                  key={milestone.id}
                                  className="border-b border-[#EEEEEE] last:border-b-0"
                                >
                                  <td className="whitespace-nowrap px-4 py-4 text-sm text-[#777777]">
                                    {String(i + 1).padStart(2, "0")}
                                  </td>

                                  <td className="max-w-[280px] px-4 py-4">
                                    <p className="truncate text-sm font-medium text-[#1f1e30]">
                                      {milestone.name}
                                    </p>

                                    {milestone.description && (
                                      <p className="mt-1 truncate text-xs text-[#777777]">
                                        {milestone.description}
                                      </p>
                                    )}
                                  </td>

                                  {/* STATUS */}
                                  <td className="whitespace-nowrap px-4 py-4">
                                    <span
                                      className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(
                                        milestone.status,
                                      )}`}
                                    >
                                      {getStatusLabel(milestone.status)}
                                    </span>
                                  </td>

                                  {/* VISIBILITAS */}
                                  <td className="px-4 py-4 align-middle">
                                    <div className="flex min-h-full items-center">
                                      {isStaff ? (
                                        <span
                                          className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${
                                            milestone.client_visible
                                              ? "bg-[#E8F5C8] text-[#1f1e30]"
                                              : "bg-[#F5F5F4] text-[#777777]"
                                          }`}
                                        >
                                          {milestone.client_visible
                                            ? "Klien"
                                            : "Internal"}
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          role="switch"
                                          aria-checked={
                                            milestone.client_visible
                                          }
                                          disabled={loadingId === milestone.id}
                                          onClick={() =>
                                            toggleVisibility(milestone)
                                          }
                                          className="inline-flex items-center gap-2.5 disabled:cursor-wait"
                                        >
                                          <span
                                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                                              milestone.client_visible
                                                ? "bg-[#B7FE1A]"
                                                : "bg-[#D4D4D4]"
                                            } ${loadingId === milestone.id ? "opacity-50" : ""}`}
                                          >
                                            <span
                                              className={`absolute h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform ${
                                                milestone.client_visible
                                                  ? "translate-x-[23px]"
                                                  : "translate-x-[3px]"
                                              }`}
                                            />
                                          </span>
                                          <span className="text-xs font-medium text-[#555563]">
                                            {milestone.client_visible
                                              ? "Klien"
                                              : "Internal"}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </section>
                );
              })
            ) : (
              <div className="flex min-h-[254px] flex-col items-center justify-center px-5 py-13 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F1FFCC]">
                  <span
                    className="material-symbols-outlined text-[#1f1e30]"
                    aria-hidden="true"
                    style={{
                      fontSize: "22px",
                      fontWeight: 400,
                      lineHeight: 1,
                      fontFeatureSettings: '"liga"',
                    }}
                  >
                    flag
                  </span>
                </div>

                <h3 className="mt-4 text-sm font-semibold text-[#1f1e30]">
                  Belum Ada Milestone
                </h3>

                <p className="mt-1 text-sm text-[#777777]">
                  {search
                    ? `Tidak ada hasil untuk "${search}". Coba kata kunci lain.`
                    : "Belum ada milestone yang terdaftar untuk ditampilkan."}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* POPUP KONFIRMASI VISIBILITAS MILESTONE */}
      {visibilityTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              loadingId !== visibilityTarget.id
            ) {
              setVisibilityTarget(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="visibility-milestone-title"
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl sm:p-7"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f1ffcc] text-[#1f1e30]">
              <span className="material-symbols-outlined text-[28px]">
                {visibilityTarget.client_visible
                  ? "visibility_off"
                  : "visibility"}
              </span>
            </div>

            <div className="mt-5 text-center">
              <h2
                id="visibility-milestone-title"
                className="text-lg font-semibold text-[#1f1e30]"
              >
                {visibilityTarget.client_visible
                  ? "Sembunyikan Milestone?"
                  : "Tampilkan Milestone kepada Klien?"}
              </h2>
              <p className="mx-auto mt-3 w-full max-w-[300px] text-center text-sm leading-6 text-[#777777] [text-wrap:balance]">
                {visibilityTarget.client_visible
                  ? "Milestone ini tidak akan dapat dilihat klien lagi dan hanya tersedia untuk tim internal."
                  : "Klien dapat melihat milestone ini melalui halaman proyek publik."}
              </p>
              <p className="mt-3 break-words text-sm font-semibold text-[#1f1e30] [overflow-wrap:anywhere]">
                “{visibilityTarget.name}”
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => setVisibilityTarget(null)}
                disabled={loadingId === visibilityTarget.id}
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-[#1f1e30] px-5 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={loadingId === visibilityTarget.id}
                onClick={confirmVisibilityToggle}
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-[#B7FE1A] px-5 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
              >
                {loadingId === visibilityTarget.id
                  ? "Memproses..."
                  : visibilityTarget.client_visible
                    ? "Sembunyikan"
                    : "Tampilkan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function ChevronIcon() {
  return (
    <svg
      className="h-6 w-6"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
