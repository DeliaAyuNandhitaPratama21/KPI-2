"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "../../../lib/supabase/client";
import CopyPublicLink from "../../../components/copy-public-link";
import ProjectActions, {
  ProjectDeleteNotification,
  ProjectVisibilityToggle,
} from "./ProjectActions";

type Profile = {
  id: string;
  name: string;
  role: string;
};

type Relation<T> = T | T[] | null;

type ProjectRow = {
  id: number;
  project_name: string | null;
  project_type: string | null;
  deadline: string | null;
  pic_id: string | null;
  public_visibility: boolean;
  public_token: string | null;
  clients: Relation<{ company_name: string | null }>;
  project_statuses: Relation<{ name: string | null }>;
  project_manager: Relation<{ name: string | null; role: string | null }>;
  staff_pic: Relation<{ name: string | null; role: string | null }>;
  tasks: { status: string | null }[] | null;
};

type ProjectData = {
  projects: ProjectRow[];
  staffByProject: Record<number, { name: string; role?: string }[]>;
};

type DeadlineInfo = {
  label: string;
  type: "overdue" | "today" | "upcoming" | "completed";
};

const TEXT = {
  sectionTitle: "text-lg font-semibold text-[#1f1e30]",
  subtitle: "mt-1 text-sm text-[#777777]",
  secondary: "text-sm text-[#555563]",
  primaryButton:
    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-4 text-sm font-[500] text-[#1f1e30] transition-colors hover:bg-[#a8ed12] sm:w-[130px]",
  secondaryButton:
    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1f1e30] px-4 text-sm font-[500] text-white transition-colors hover:bg-[#333247] sm:w-[130px]",
};

const projectDeadlineDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function getJakartaDateKey() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

function getDeadlineInfo(
  deadline: string | null | undefined,
  status: string | null | undefined,
  today: string,
): DeadlineInfo | null {
  if (!deadline) return null;

  if (status?.trim().toLowerCase() === "selesai") {
    return { label: "Selesai", type: "completed" };
  }

  const deadlineDate = deadline.slice(0, 10);
  const [todayYear, todayMonth, todayDay] = today.split("-").map(Number);
  const [deadlineYear, deadlineMonth, deadlineDay] = deadlineDate
    .split("-")
    .map(Number);

  const todayTime = Date.UTC(todayYear, todayMonth - 1, todayDay);
  const deadlineTime = Date.UTC(
    deadlineYear,
    deadlineMonth - 1,
    deadlineDay,
  );
  const difference = Math.round((deadlineTime - todayTime) / 86400000);

  if (difference < 0) {
    return { label: `Terlambat ${Math.abs(difference)} hari`, type: "overdue" };
  }
  if (difference === 0) {
    return { label: "Deadline hari ini", type: "today" };
  }
  return { label: `${difference} hari lagi`, type: "upcoming" };
}

function firstRelation<T>(relation: Relation<T>): T | null {
  if (Array.isArray(relation)) return relation[0] ?? null;
  return relation ?? null;
}

async function fetchProjects(
  search: string,
): Promise<ProjectData> {
  const supabase = createClient();
  const keyword = search.replace(/[,%()]/g, "").trim();

  let query = supabase
    .from("projects")
    .select(
      `
        id,
        project_name,
        project_type,
        deadline,
        pic_id,
        public_visibility,
        public_token,
        clients:clients!projects_client_id_fkey ( company_name ),
        project_statuses ( name ),
        project_manager:users!projects_pic_id_fkey ( name, role ),
        staff_pic:users!projects_pic_fkey ( name, role ),
        tasks ( status )
      `,
    )
    .eq("is_archived", false);

  if (keyword) {
    const pattern = `%${keyword}%`;

    const [
      { data: matchingUsers, error: usersError },
      { data: matchingClients, error: clientsError },
      { data: matchingStatuses, error: statusesError },
    ] = await Promise.all([
      supabase.from("users").select("id").ilike("name", pattern),
      supabase.from("clients").select("id").ilike("company_name", pattern),
      supabase
        .from("project_statuses")
        .select("id")
        .ilike("name", pattern),
    ]);

    if (usersError) throw usersError;
    if (clientsError) throw clientsError;
    if (statusesError) throw statusesError;

    const matchingUserIds = (matchingUsers ?? []).map((user) => user.id);
    const matchingClientIds = (matchingClients ?? []).map(
      (client) => client.id,
    );
    const matchingStatusIds = (matchingStatuses ?? []).map(
      (status) => status.id,
    );

    const filters = [
      `project_name.ilike.${pattern}`,
      `project_type.ilike.${pattern}`,
    ];

    if (matchingClientIds.length) {
      filters.push(`client_id.in.(${matchingClientIds.join(",")})`);
    }
    if (matchingStatusIds.length) {
      filters.push(`status_id.in.(${matchingStatusIds.join(",")})`);
    }
    if (matchingUserIds.length) {
      filters.push(`pic_id.in.(${matchingUserIds.join(",")})`);
      filters.push(`pic.in.(${matchingUserIds.join(",")})`);
    }

    query = query.or(filters.join(","));
  }

  const { data, error } = await query.order("created_at", {
    ascending: false,
  });

  if (error) throw error;

  const projects = (data ?? []) as unknown as ProjectRow[];
  const projectIds = projects.map((project) => project.id);
  const staffByProject: ProjectData["staffByProject"] = {};

  if (projectIds.length) {
    const { data: projectMembers, error: membersError } = await supabase
      .from("project_members")
      .select("project_id, user_id")
      .in("project_id", projectIds);

    if (membersError) {
      console.error("Gagal memuat anggota proyek:", membersError);
    } else if (projectMembers?.length) {
      const memberUserIds = [
        ...new Set(projectMembers.map((member) => member.user_id)),
      ];

      const { data: memberUsers, error: memberUsersError } = await supabase
        .from("users")
        .select("id, name, role")
        .in("id", memberUserIds);

      if (memberUsersError) {
        console.error(
          "Gagal memuat nama anggota proyek:",
          memberUsersError,
        );
      } else {
        const usersById = new Map(
          (memberUsers ?? []).map((user) => [user.id, user]),
        );

        projectMembers.forEach((member) => {
          const user = usersById.get(member.user_id);
          if (!user?.name) return;

          staffByProject[member.project_id] ??= [];
          staffByProject[member.project_id].push({
            name: user.name,
            role: user.role,
          });
        });
      }
    }
  }

  return { projects, staffByProject };
}

export default function ProjectsClient({
  profile,
  initialSearch = "",
}: {
  profile: Profile;
  initialSearch?: string;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState(initialSearch);
  const todayJakarta = useMemo(() => getJakartaDateKey(), []);

  const {
    data,
    isPending,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["projects", profile.id, profile.role, search],
    queryFn: () => fetchProjects(search),
    staleTime: Infinity,
    gcTime: Infinity,
    // Selalu ambil ulang data ketika halaman daftar proyek dibuka kembali.
    // Ini diperlukan agar hasil restore dari halaman Arsip tidak tertahan cache lama.
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  useEffect(() => {
    const syncSearchFromUrl = () => {
      setSearch(new URLSearchParams(window.location.search).get("search")?.trim() ?? "");
    };
    window.addEventListener("popstate", syncSearchFromUrl);
    return () => window.removeEventListener("popstate", syncSearchFromUrl);
  }, []);

  // Sinkronkan cache setelah aksi proyek berhasil.
  // Perubahan arsip/restore juga memengaruhi daftar file proyek.
  useEffect(() => {
    const invalidateProjectData = () => {
      void queryClient.invalidateQueries({
        queryKey: ["projects"],
      });

      void queryClient.invalidateQueries({
        queryKey: ["files"],
      });
    };

    window.addEventListener(
      "project-action-success",
      invalidateProjectData,
    );
    window.addEventListener(
      "project-delete-success",
      invalidateProjectData,
    );

    return () => {
      window.removeEventListener(
        "project-action-success",
        invalidateProjectData,
      );
      window.removeEventListener(
        "project-delete-success",
        invalidateProjectData,
      );
    };
  }, [queryClient]);

  const projects = data?.projects ?? [];
  const staffByProject = data?.staffByProject ?? {};
  const isAdmin = profile.role === "Admin";
  const canDelete = isAdmin || profile.role === "Project Manager";
  // Perubahan data proyek selain penghapusan tetap khusus Admin.
  const canManage = isAdmin;

  const updateSearch = useCallback((nextSearch: string) => {
    const params = new URLSearchParams(window.location.search);
    const trimmed = nextSearch.trim();

    if (trimmed) params.set("search", trimmed);
    else params.delete("search");

    const queryString = params.toString();
    const nextUrl = queryString
      ? `${window.location.pathname}?${queryString}`
      : window.location.pathname;

    setSearch(trimmed);
    // Native history API mengubah URL tanpa meminta ulang Server Component.
    window.history.replaceState(null, "", nextUrl);
  }, []);

  return (
    <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
      <ProjectDeleteNotification />

      <div className="mb-8 mt-2 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <ProjectsSearch search={search} onSearchChange={updateSearch} />

        {isAdmin && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link href="/dashboard/projects/archive" className={TEXT.secondaryButton}>
              <span
                className="material-symbols-outlined inline-flex items-center justify-center leading-none"
                aria-hidden="true"
                style={{ fontSize: "20px", fontFeatureSettings: '"liga"' }}
              >
                archive
              </span>
              Arsip
            </Link>

            <Link href="/dashboard/projects/new" className={TEXT.primaryButton}>
              <span
                className="material-symbols-outlined inline-flex items-center justify-center leading-none"
                aria-hidden="true"
                style={{ fontSize: "20px", fontFeatureSettings: '"liga"' }}
              >
                add
              </span>
              Tambah
            </Link>
          </div>
        )}
      </div>

      <section className="max-w-full overflow-hidden rounded-2xl border border-[#EEEEEE] bg-white shadow-[0_2px_10px_rgba(31,30,48,0.04)]">
        <div className="border-b border-[#EEEEEE] px-5 py-5 sm:px-6">
          <h2 className={TEXT.sectionTitle}>Daftar Proyek</h2>
          <p className={TEXT.subtitle}>
            {isPending ? "Memuat proyek..." : `${projects.length} proyek terdaftar`}
            {!isPending && isFetching ? " · Memperbarui..." : ""}
          </p>
        </div>

        {isPending ? (
          <div className="flex min-h-[254px] items-center justify-center text-sm text-[#777777]">
            Memuat data proyek...
          </div>
        ) : isError ? (
          <div className="flex min-h-[254px] flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="text-sm text-red-600">
              Data proyek gagal dimuat. {error instanceof Error ? error.message : ""}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="rounded-lg bg-[#1f1e30] px-4 py-2 text-sm text-white"
            >
              Coba Lagi
            </button>
          </div>
        ) : projects.length > 0 ? (
          <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-[#D6D3D1] scrollbar-track-transparent hover:scrollbar-thumb-[#A8A8A8]">
            <table
              className={`w-full ${
                canDelete ? "min-w-[1150px]" : "min-w-[1050px]"
              } table-auto border-collapse text-left`}
            >
              <thead>
                <tr className="border-b border-[#EEEEEE] bg-[#fafaf9] text-left text-xs font-semibold uppercase tracking-wide text-[#777777]">
                  <th className="whitespace-nowrap py-4 pl-5 pr-7 sm:pl-6">Nama Proyek</th>
                  <th className="whitespace-nowrap px-7 py-4">Nama Klien</th>
                  <th className="whitespace-nowrap px-7 py-4">Penanggung Jawab</th>
                  <th className="whitespace-nowrap px-7 py-4">Status Proyek</th>
                  <th className="px-7 py-4">Progres</th>
                  <th className="whitespace-nowrap px-7 py-4">Tenggat Waktu</th>
                  <th className="whitespace-nowrap px-7 py-4">Visibilitas</th>
                  <th className="whitespace-nowrap px-7 py-4">Tautan Publik</th>
                  {canDelete && <th className="px-7 py-4 text-center">Tindakan</th>}
                </tr>
              </thead>

              <tbody>
                {projects.map((project) => {
                  const projectStatus = firstRelation(project.project_statuses)?.name;
                  const deadlineInfo = getDeadlineInfo(
                    project.deadline,
                    projectStatus,
                    todayJakarta,
                  );
                  const projectTasks = Array.isArray(project.tasks) ? project.tasks : [];
                  const completedTasks = projectTasks.filter((task) => {
                    const status = task.status?.trim().toLowerCase();
                    return status === "done" || status === "selesai" || status === "completed";
                  }).length;
                  const progress = projectTasks.length
                    ? Math.round((completedTasks / projectTasks.length) * 100)
                    : 0;

                  const manager = firstRelation(project.project_manager);
                  const legacyStaff = firstRelation(project.staff_pic);
                  const projectStaff = staffByProject[project.id] ?? [];
                  const displayedStaff =
                    projectStaff.length > 0
                      ? projectStaff
                      : legacyStaff?.name
                        ? [{ name: legacyStaff.name, role: legacyStaff.role ?? undefined }]
                        : [];

                  return (
                    <tr key={project.id} className="border-b border-[#EEEEEE] last:border-b-0">
                      <td className="min-w-[240px] py-4 pl-5 pr-7 sm:pl-6">
                        <p className="text-sm font-medium text-[#1f1e30]">
                          {project.project_name || "-"}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {project.project_type || "-"}
                        </p>
                      </td>

                      <td className={`whitespace-nowrap px-7 py-4 ${TEXT.secondary}`}>
                        {firstRelation(project.clients)?.company_name || "-"}
                      </td>

                      <td className="px-7 py-4">
                        <div className="flex min-w-[220px] flex-col gap-2.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-sm font-medium leading-5 text-[#1f1e30]">
                              {manager?.name || "-"}
                            </span>
                            {manager?.role && (
                              <span
                                title={manager.role}
                                className="inline-flex shrink-0 items-center rounded-full bg-[#DCE8F2] px-2 py-0.5 text-[10px] font-medium text-[#1f1e30]"
                              >
                                PM
                              </span>
                            )}
                          </div>

                          {displayedStaff.map((staff, index) => (
                            <div
                              key={`${project.id}-staff-${index}`}
                              className="flex flex-wrap items-center gap-x-2 gap-y-1"
                            >
                              <span className="text-sm font-medium leading-5 text-[#1f1e30]">
                                {staff.name}
                              </span>
                              {staff.role && (
                                <span
                                  title={staff.role}
                                  className="inline-flex shrink-0 items-center rounded-full bg-[#F3D49A] px-2 py-0.5 text-[10px] font-medium text-[#1f1e30]"
                                >
                                  Staff
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>

                      <td className="px-7 py-4">
                        <ProjectStatusBadge status={projectStatus} />
                      </td>

                      <td className="px-7 py-4">
                        <div className="w-32">
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <span className="text-xs text-[#777777]">Progres</span>
                            <span className="text-xs font-medium text-[#1f1e30]">
                              {progress}%
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-[#EEEEEE]">
                            <div
                              className="h-full rounded-full bg-[#B7FE1A] transition-all"
                              style={{
                                width: `${Math.min(100, Math.max(0, progress))}%`,
                              }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="px-7 py-4">
                        <div className="flex flex-col items-start gap-2">
                          <span className="whitespace-nowrap text-left text-xs text-[#555563]">
                            {project.deadline
                              ? projectDeadlineDateFormatter.format(
                                  new Date(`${String(project.deadline).slice(0, 10)}T00:00:00Z`),
                                )
                              : "-"}
                          </span>
                          {deadlineInfo && (
                            <DeadlineBadge
                              label={deadlineInfo.label}
                              type={deadlineInfo.type}
                            />
                          )}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-7 py-4">
                        <ProjectVisibilityToggle
                          projectId={project.id}
                          projectName={project.project_name || "Proyek tanpa nama"}
                          actorName={profile.name}
                          initialVisibility={project.public_visibility}
                          canManage={
                            isAdmin ||
                            (profile.role === "Project Manager" &&
                              project.pic_id === profile.id)
                          }
                        />
                      </td>

                      <td className="px-7 py-4">
                        {project.public_visibility && project.public_token ? (
                          <div className="flex items-center gap-2">
                            <a
                              href={`/project/${project.public_token}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-[#1f1e30] px-3 py-1.5 text-sm font-normal text-white transition-colors hover:bg-[#333247]"
                            >
                              Buka
                            </a>
                            <CopyPublicLink token={project.public_token} />
                          </div>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-[#F5F5F4] px-3 py-1 text-xs font-medium text-[#1f1e30]">
                            Nonaktif
                          </span>
                        )}
                      </td>

                      {canDelete && (
                        <td className="px-7 py-4">
                          <ProjectActions
                            projectId={project.id}
                            projectName={project.project_name || "Proyek tanpa nama"}
                            canDelete={canDelete}
                            canArchive={isAdmin}
                          />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex min-h-[254px] flex-col items-center justify-center px-5 py-13 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F1FFCC]">
              <ProjectIcon />
            </div>
            <h3 className="mt-4 text-sm font-semibold text-[#1f1e30]">
              {search ? "Proyek Tidak Ditemukan" : "Belum Ada Proyek"}
            </h3>
            <p className="mt-1 text-sm text-[#777777]">
              {search
                ? "Tidak ada proyek yang sesuai dengan pencarian."
                : "Belum ada proyek yang terdaftar untuk ditampilkan."}
            </p>
            {!search && isAdmin && (
              <Link
                href="/dashboard/projects/new"
                className="mt-5 inline-flex items-center justify-center whitespace-nowrap text-sm font-medium text-[#65A30D] transition-colors hover:text-[#4D7C0F]"
              >
                Tambah Proyek Pertama
              </Link>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

function ProjectsSearch({
  search,
  onSearchChange,
}: {
  search: string;
  onSearchChange: (value: string) => void;
}) {
  const [searchInput, setSearchInput] = useState(search);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (searchInput.trim() !== search) onSearchChange(searchInput);
    }, 500);

    return () => window.clearTimeout(timeout);
  }, [searchInput, search, onSearchChange]);

  return (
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
        placeholder="Cari proyek..."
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
  );
}

function DeadlineBadge({
  label,
  type,
}: {
  label: string;
  type: "overdue" | "today" | "upcoming" | "completed";
}) {
  const styles = {
    overdue: "bg-[#fce2d3] text-[#1f1e30]",
    today: "bg-[#feefd2] text-[#1f1e30]",
    upcoming: "bg-[#E8F5C8] text-[#1f1e30]",
    completed: "bg-[#DCE8F2] text-[#1f1e30]",
  };

  return (
    <span
      className={`inline-flex h-6 w-fit shrink-0 items-center justify-center whitespace-nowrap rounded-full px-4 text-center text-[10px] font-semibold ${styles[type]}`}
    >
      {label}
    </span>
  );
}

function ProjectStatusBadge({
  status,
}: {
  status: string | null | undefined;
}) {
  const normalizedStatus = status?.toLowerCase().trim() ?? "";
  const statusStyles: Record<string, string> = {
    "menunggu antrian": "bg-[#e2e8e0]",
    berjalan: "bg-[#E8F5C8]",
    ditunda: "bg-[#feefd2]",
    selesai: "bg-[#DCE8F2]",
  };
  const badgeColor = statusStyles[normalizedStatus] ?? "bg-[#F5F5F4]";

  return (
    <span
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-full px-4 py-1 text-xs font-medium text-[#1f1e30] ${badgeColor}`}
    >
      {status || "-"}
    </span>
  );
}

function ProjectIcon() {
  return (
    <span
      className="material-symbols-outlined"
      aria-hidden="true"
      style={{
        fontSize: "22px",
        color: "#1f1e30",
        fontWeight: 400,
        lineHeight: 1,
        fontFeatureSettings: '"liga"',
      }}
    >
      folder_open
    </span>
  );
}
