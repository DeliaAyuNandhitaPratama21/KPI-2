
"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type SelectHTMLAttributes,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "../../../../lib/supabase/client";
import { createActivityLog } from "../../../../lib/activity-log";

type Project = {
  id: string | number;
  project_name: string;
  pic_id: string | null;
};

type Milestone = {
  id: string | number;
  project_id: string | number;
  name: string;
};

type User = {
  id: string;
  name: string;
  role: string;
};

type ScheduledTask = {
  id: string | number;
  title: string;
  deadline: string;
  assigned_to: string | null;
  milestone_id: string | number | null;
  assignee_name: string;
  milestone_name: string;
};

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatCalendarDate(value: string) {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

const TEXT = {
  label: "block text-sm font-medium text-[#1f1e30]",

  input:
    "h-[54px] w-full rounded-xl border border-[#EEEEEE] bg-white px-4 text-sm text-[#1f1e30] outline-none transition-colors placeholder:text-[#999999] focus:border-[#1f1e30] disabled:cursor-not-allowed disabled:opacity-50",

  textarea:
    "w-full resize-y rounded-xl border border-[#EEEEEE] bg-white px-4 py-3 text-sm leading-6 text-[#1f1e30] outline-none transition-colors placeholder:text-[#999999] focus:border-[#1f1e30] disabled:cursor-not-allowed disabled:opacity-50",

  primaryButton:
    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-4 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]",

  secondaryButton:
    "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1f1e30] px-4 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]",
};

const fieldClass = "flex flex-col gap-2";

const formClass =
  "flex max-w-5xl flex-col gap-6 rounded-2xl border border-[#EEEEEE] bg-white p-5 shadow-[0_2px_10px_rgba(31,30,48,0.04)] sm:p-8";

function BackLink() {
  return (
    <div className="mb-6">
      <Link
        href="/dashboard/tasks"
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

function CustomSelect({
  children,
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative w-full">
      <select
        {...props}
        className={`${TEXT.input} appearance-none ${className || ""}`}
      >
        {children}
      </select>
      <SelectArrow />
    </div>
  );
}

export default function NewTaskPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [projects, setProjects] = useState<Project[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [assignees, setAssignees] = useState<User[]>([]);

  const [projectId, setProjectId] = useState("");
  const [milestoneId, setMilestoneId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [deadline, setDeadline] = useState("");
  const [scheduledTasks, setScheduledTasks] = useState<ScheduledTask[]>([]);
  const [loadingScheduledTasks, setLoadingScheduledTasks] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );

  const [loading, setLoading] = useState(true);
  const [loadingMilestones, setLoadingMilestones] = useState(false);
  const [loadingAssignees, setLoadingAssignees] = useState(false);
  const [saving, setSaving] = useState(false);
  const submitLockRef = useRef(false);
  const [error, setError] = useState("");

  // MEMUAT DATA AWAL
  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      setError("");

      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (cancelled) return;

        if (userError || !user) {
          router.push("/login");
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("users")
          .select("role")
          .eq("id", user.id)
          .single();

        if (cancelled) return;

        if (profileError || !profile) {
          setError("Data pengguna tidak ditemukan.");
          return;
        }

        if (
          profile.role !== "Admin" &&
          profile.role !== "Project Manager"
        ) {
          router.push("/dashboard/tasks");
          return;
        }

        let projectsQuery = supabase
          .from("projects")
          .select("id, project_name, pic_id")
          .eq("is_archived", false);

        // Project Manager hanya dapat membuat tugas
        // pada proyek yang menjadi tanggung jawabnya.
        if (profile.role === "Project Manager") {
          projectsQuery = projectsQuery.eq("pic_id", user.id);
        }

        const projectsResult = await projectsQuery.order("created_at", {
          ascending: false,
        });

        if (cancelled) return;

        if (projectsResult.error) {
          setError(
            `Data proyek gagal dimuat: ${projectsResult.error.message}`
          );
          return;
        }

        setProjects((projectsResult.data || []) as Project[]);
      } catch (loadError) {
        console.error("Load task form error:", loadError);

        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? `Gagal memuat data: ${loadError.message}`
              : "Terjadi kesalahan saat memuat data."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [router, supabase]);

  // MEMUAT PENANGGUNG JAWAB BERDASARKAN ANGGOTA PROYEK
  useEffect(() => {
    let cancelled = false;

    async function loadAssignees() {
      setAssignees([]);

      if (!projectId) {
        setLoadingAssignees(false);
        return;
      }

      const selectedProject = projects.find(
        (project) => String(project.id) === String(projectId)
      );

      if (!selectedProject) {
        setLoadingAssignees(false);
        return;
      }

      setLoadingAssignees(true);

      try {
        const { data: memberRows, error: membersError } = await supabase
          .from("project_members")
          .select("user_id")
          .eq("project_id", projectId);

        if (membersError) {
          throw new Error(
            `Data anggota proyek gagal dimuat: ${membersError.message}`
          );
        }

        const memberIds = (memberRows || []).map(
          (member) => member.user_id
        );

        const allowedUserIds = Array.from(
          new Set(
            [selectedProject.pic_id, ...memberIds].filter(
              (id): id is string => Boolean(id)
            )
          )
        );

        if (allowedUserIds.length === 0) {
          if (!cancelled) setAssignees([]);
          return;
        }

        const { data: usersData, error: usersError } = await supabase
          .from("users")
          .select("id, name, role")
          .in("id", allowedUserIds)
          .eq("role", "Staff")
          .order("name", { ascending: true });

        if (usersError) {
          throw new Error(
            `Data penanggung jawab gagal dimuat: ${usersError.message}`
          );
        }

        if (!cancelled) {
          setAssignees((usersData || []) as User[]);
        }
      } catch (loadError) {
        console.error("Load project assignees error:", loadError);

        if (!cancelled) {
          setAssignees([]);
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Terjadi kesalahan saat memuat anggota proyek."
          );
        }
      } finally {
        if (!cancelled) setLoadingAssignees(false);
      }
    }

    loadAssignees();

    return () => {
      cancelled = true;
    };
  }, [projectId, projects, supabase]);

  // MEMUAT TAHAPAN BERDASARKAN PROYEK YANG DIPILIH
  useEffect(() => {
    let cancelled = false;

    async function loadMilestones() {
      setMilestones([]);

      if (!projectId) {
        setLoadingMilestones(false);
        return;
      }

      setLoadingMilestones(true);
      setError("");

      try {
        const { data, error } = await supabase
          .from("milestones")
          .select("id, project_id, name")
          .eq("project_id", projectId)
          .order("sort_order", { ascending: true });

        if (cancelled) return;

        if (error) {
          setError(`Data tahapan gagal dimuat: ${error.message}`);
          setMilestones([]);
          return;
        }

        setMilestones((data || []) as Milestone[]);
      } catch (loadError) {
        console.error("Load milestones error:", loadError);

        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? `Data tahapan gagal dimuat: ${loadError.message}`
              : "Terjadi kesalahan saat memuat tahapan proyek."
          );
          setMilestones([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingMilestones(false);
        }
      }
    }

    loadMilestones();

    return () => {
      cancelled = true;
    };
  }, [projectId, supabase]);

  // MEMUAT TUGAS YANG SUDAH MEMILIKI DEADLINE PADA PROYEK TERPILIH
  useEffect(() => {
    let cancelled = false;

    async function loadScheduledTasks() {
      setScheduledTasks([]);

      if (!projectId) {
        setLoadingScheduledTasks(false);
        return;
      }

      setLoadingScheduledTasks(true);

      try {
        const { data: taskRows, error: tasksError } = await supabase
          .from("tasks")
          .select("id, title, deadline, assigned_to, milestone_id")
          .eq("project_id", projectId)
          .not("deadline", "is", null)
          .order("deadline", { ascending: true });

        if (tasksError) {
          throw new Error(`Jadwal tugas gagal dimuat: ${tasksError.message}`);
        }

        const rows = taskRows || [];
        const assigneeIds = Array.from(
          new Set(
            rows
              .map((task) => task.assigned_to)
              .filter((id): id is string => Boolean(id)),
          ),
        );

        let userNames = new Map<string, string>();

        if (assigneeIds.length > 0) {
          const { data: userRows, error: userError } = await supabase
            .from("users")
            .select("id, name")
            .in("id", assigneeIds);

          if (userError) {
            throw new Error(`Nama Staff gagal dimuat: ${userError.message}`);
          }

          userNames = new Map(
            (userRows || []).map((user) => [user.id, user.name]),
          );
        }

        if (cancelled) return;

        setScheduledTasks(
          rows.map((task) => ({
            id: task.id,
            title: task.title || "Tanpa judul",
            deadline: String(task.deadline).slice(0, 10),
            assigned_to: task.assigned_to,
            milestone_id: task.milestone_id,
            assignee_name: task.assigned_to
              ? userNames.get(task.assigned_to) || "Staff tidak diketahui"
              : "Belum ditentukan",
            milestone_name:
              milestones.find(
                (milestone) =>
                  String(milestone.id) === String(task.milestone_id),
              )?.name || "Tanpa milestone",
          })),
        );
      } catch (loadError) {
        console.error("Load scheduled tasks error:", loadError);
        if (!cancelled) {
          setScheduledTasks([]);
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Terjadi kesalahan saat memuat jadwal tugas.",
          );
        }
      } finally {
        if (!cancelled) setLoadingScheduledTasks(false);
      }
    }

    loadScheduledTasks();

    return () => {
      cancelled = true;
    };
  }, [projectId, milestones, supabase]);

  // DATA KALENDER
  const calendarDays = (() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    return [
      ...Array.from({ length: firstDay }, () => null),
      ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
    ];
  })();

  const tasksByDate = new Map<string, ScheduledTask[]>();
  scheduledTasks.forEach((task) => {
    const existing = tasksByDate.get(task.deadline) || [];
    existing.push(task);
    tasksByDate.set(task.deadline, existing);
  });

  const selectedDateTasks = deadline
    ? tasksByDate.get(deadline) || []
    : [];

  // GANTI PROYEK DAN RESET TAHAPAN
  function handleProjectChange(newProjectId: string) {
    setProjectId(newProjectId);
    setMilestoneId("");
    setAssignedToId("");
    setDeadline("");
    setMilestones([]);
    setAssignees([]);
    setScheduledTasks([]);
    setError("");
  }

  // TAMBAH TUGAS
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (submitLockRef.current || saving || loading) return;

    setError("");

    if (!projectId) {
      setError("Silakan pilih proyek.");
      return;
    }

    if (!title.trim()) {
      setError("Nama tugas wajib diisi.");
      return;
    }

    if (loadingMilestones) {
      setError("Tunggu sampai data tahapan selesai dimuat.");
      return;
    }

    if (
      milestoneId &&
      !milestones.some(
        (milestone) =>
          String(milestone.id) === String(milestoneId) &&
          String(milestone.project_id) === String(projectId)
      )
    ) {
      setError("Tahapan yang dipilih tidak sesuai dengan proyek.");
      return;
    }

    // VALIDASI PENANGGUNG JAWAB
    const selectedAssignee = assignees.find(
      (user) => user.id === assignedToId
    );

    if (!selectedAssignee) {
      setError("Silakan pilih satu Staff sebagai penanggung jawab tugas.");
      return;
    }

    if (selectedAssignee.role !== "Staff") {
      setError("Penanggung jawab tugas harus merupakan Staff.");
      return;
    }

    // Kunci sinkron mencegah submit kedua sebelum React selesai render ulang.
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSaving(true);

    try {
      // RPC menyimpan tugas dan seluruh penanggung jawab
      // dalam satu transaksi.
      // assigned_to tetap diisi Staff pertama untuk kompatibilitas data lama.
      const { data: taskData, error: taskError } = await supabase.rpc(
        "create_task_with_assignees",
        {
          p_project_id: Number(projectId),
          p_milestone_id: milestoneId ? Number(milestoneId) : null,
          p_title: title.trim(),
          p_description: description.trim() || null,
          p_assignee_ids: [assignedToId],
          p_priority: "Medium",
          p_status: "Pending",
          p_deadline: deadline || null,
          p_client_visible: false,
        }
      );

      if (taskError) {
        setError(`Tugas gagal disimpan: ${taskError.message}`);
        return;
      }

      const task = taskData as {
        id: number | string;
        project_id: number | string;
        title: string;
        assigned_to: string | null;
        status: string;
        priority: string;
        deadline: string | null;
        client_visible: boolean;
      } | null;

      if (!task) {
        setError("Tugas belum berhasil disimpan. Silakan coba lagi.");
        return;
      }

      // Catat aktivitas pembuatan tugas melalui frontend.
      try {
        const taskTitle = task.title?.trim() || title.trim() || "Tanpa Judul";
        const selectedProject = projects.find(
          (project) => String(project.id) === String(task.project_id),
        );

        const { error: logError } = await createActivityLog({
          action: "CREATE_TASK",
          description: `Menambahkan tugas "${taskTitle}" pada proyek "${selectedProject?.project_name}".`,
          projectId: task.project_id,
          metadata: {
            task_id: task.id,
            task_title: taskTitle,
            project_id: task.project_id,
            project_name: selectedProject?.project_name || "",
            milestone_id: milestoneId ? Number(milestoneId) : null,
            assigned_to: assignedToId,
            deadline: deadline || null,
          },
        });

        if (logError) {
          console.error("Gagal mencatat aktivitas pembuatan tugas:", logError);
        }
      } catch (logError) {
        console.error("Gagal mencatat aktivitas pembuatan tugas:", logError);
      }

      window.location.assign(
        `/dashboard/tasks?success=created&expanded=${encodeURIComponent(
          projectId
        )}`
      );
    } catch (submitError) {
      console.error("Create task error:", submitError);

      setError(
        submitError instanceof Error
          ? `Terjadi kesalahan: ${submitError.message}`
          : "Terjadi kesalahan saat menyimpan tugas. Silakan coba lagi."
      );
    } finally {
      submitLockRef.current = false;
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
      <BackLink />

      {error && (
        <div
          role="alert"
          className="mb-6 max-w-5xl rounded-xl border border-red-200 bg-white px-4 py-3 text-sm text-red-600"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className={formClass}>
        {/* PROYEK */}
        <div className={fieldClass}>
          <label htmlFor="project" className={TEXT.label}>
            Proyek <span className="text-red-500">*</span>
          </label>

          <CustomSelect
            id="project"
            value={projectId}
            onChange={(e) => handleProjectChange(e.target.value)}
            required
            disabled={loading || saving}
          >
            <option value="" disabled hidden>
              Pilih proyek
            </option>

            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.project_name}
              </option>
            ))}
          </CustomSelect>

          {projects.length === 0 && (
            <p className="text-xs leading-5 text-[#777777]">
              Belum ada proyek aktif. Tambahkan proyek terlebih dahulu sebelum
              membuat tugas.
            </p>
          )}
        </div>

        {/* TAHAPAN PROYEK */}
        <div className={fieldClass}>
          <label htmlFor="milestone" className={TEXT.label}>
            Milestone
          </label>

          <CustomSelect
            id="milestone"
            value={milestoneId}
            onChange={(e) => setMilestoneId(e.target.value)}
            disabled={!projectId || loadingMilestones || saving}
          >
            <option
              value=""
              disabled
              hidden={Boolean(
                projectId && !loadingMilestones && milestones.length > 0
              )}
            >
              {!projectId
                ? "Pilih proyek terlebih dahulu"
                : loadingMilestones
                  ? "Memuat milestone proyek..."
                  : milestones.length === 0
                    ? "Belum ada milestone proyek"
                    : "Pilih milestone proyek"}
            </option>

            {milestones.map((milestone) => (
              <option key={milestone.id} value={milestone.id}>
                {milestone.name}
              </option>
            ))}
          </CustomSelect>

          {projectId && !loadingMilestones && milestones.length === 0 && (
            <p className="text-xs leading-5 text-[#777777]">
              Belum ada tahapan proyek untuk proyek ini.
            </p>
          )}
        </div>

        {/* NAMA TUGAS */}
        <div className={fieldClass}>
          <label htmlFor="title" className={TEXT.label}>
            Nama Tugas <span className="text-red-500">*</span>
          </label>

          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Masukkan nama tugas"
            className={TEXT.input}
            required
            disabled={saving}
          />
        </div>

        {/* DESKRIPSI */}
        <div className={fieldClass}>
          <label htmlFor="description" className={TEXT.label}>
            Deskripsi Tugas
          </label>

          <textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            placeholder="Tambahkan deskripsi tugas"
            className={TEXT.textarea}
            disabled={saving}
          />
        </div>

        {/* PENANGGUNG JAWAB */}
        <div className={fieldClass}>
          <label htmlFor="assignedTo" className={TEXT.label}>
            Penanggung Jawab <span className="text-red-500">*</span>
          </label>

          <CustomSelect
            id="assignedTo"
            value={assignedToId}
            onChange={(e) => setAssignedToId(e.target.value)}
            required
            disabled={
              !projectId ||
              loadingAssignees ||
              saving ||
              assignees.length === 0
            }
          >
            <option value="" disabled hidden>
              {!projectId
                ? "Pilih proyek terlebih dahulu"
                : loadingAssignees
                  ? "Memuat anggota proyek..."
                  : assignees.length === 0
                    ? "Belum ada Staff anggota proyek"
                    : "Pilih Staff"}
            </option>

            {assignees.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </CustomSelect>

          {!projectId ? (
            <p className="text-xs leading-5 text-[#777777]">
              Pilih proyek terlebih dahulu untuk melihat anggota Staff.
            </p>
          ) : !loadingAssignees && assignees.length === 0 ? (
            <p className="text-xs leading-5 text-[#777777]">
              Belum ada Staff yang terdaftar sebagai anggota proyek ini.
            </p>
          ) : (
            <p className="text-xs leading-5 text-[#777777]">
              Pilih satu Staff dari anggota proyek sebagai penanggung jawab
              tugas.
            </p>
          )}
        </div>

        {/* KALENDER TENGGAT WAKTU */}
        <div className={fieldClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className={TEXT.label}>
              Tenggat Waktu
            </label>
            {deadline && (
              <button
                type="button"
                onClick={() => setDeadline("")}
                disabled={saving}
                className="text-xs font-medium text-[#65A30D] transition-colors hover:text-[#4D7C0F]"
              >
                Hapus tanggal
              </button>
            )}
          </div>

          <div className="max-w-md rounded-2xl border border-[#EEEEEE] bg-white p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={() =>
                  setCalendarMonth(
                    (current) =>
                      new Date(current.getFullYear(), current.getMonth() - 1, 1),
                  )
                }
                disabled={saving}
                className="flex size-9 items-center justify-center rounded-lg border border-[#EEEEEE] text-[#555563] transition-colors hover:bg-[#F7F7F5]"
              >
                <span aria-hidden="true">‹</span>
              </button>

              <p className="text-sm font-semibold capitalize text-[#1f1e30]">
                {new Intl.DateTimeFormat("id-ID", {
                  month: "long",
                  year: "numeric",
                }).format(calendarMonth)}
              </p>

              <button
                type="button"
                aria-label="Bulan berikutnya"
                onClick={() =>
                  setCalendarMonth(
                    (current) =>
                      new Date(current.getFullYear(), current.getMonth() + 1, 1),
                  )
                }
                disabled={saving}
                className="flex size-9 items-center justify-center rounded-lg border border-[#EEEEEE] text-[#555563] transition-colors hover:bg-[#F7F7F5]"
              >
                <span aria-hidden="true">›</span>
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1">
              {["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].map((day) => (
                <div
                  key={day}
                  className="flex h-8 items-center justify-center text-xs font-medium text-[#999999]"
                >
                  {day}
                </div>
              ))}

              {calendarDays.map((day, index) => {
                if (day === null) {
                  return <div key={`empty-${index}`} className="h-11" />;
                }

                const date = new Date(
                  calendarMonth.getFullYear(),
                  calendarMonth.getMonth(),
                  day,
                );
                const dateKey = toDateKey(date);
                const taskCount = tasksByDate.get(dateKey)?.length || 0;
                const isSelected = deadline === dateKey;
                const isToday = toDateKey(new Date()) === dateKey;

                return (
                  <button
                    key={dateKey}
                    type="button"
                    onClick={() => setDeadline(dateKey)}
                    disabled={saving}
                    aria-label={`${day} ${new Intl.DateTimeFormat("id-ID", {
                      month: "long",
                      year: "numeric",
                    }).format(date)}${taskCount ? `, ${taskCount} tugas` : ""}`}
                    aria-pressed={isSelected}
                    className={`relative flex h-11 flex-col items-center justify-center rounded-lg text-sm transition-colors ${
                      isSelected
                        ? "bg-[#B7FE1A] font-semibold text-[#1f1e30]"
                        : isToday
                          ? "border border-[#B7FE1A] font-semibold text-[#1f1e30] hover:bg-[#F7F7F5]"
                          : "text-[#1f1e30] hover:bg-[#F7F7F5]"
                    }`}
                  >
                    <span>{day}</span>
                    {taskCount > 0 && (
                      <span
                        className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                          isSelected ? "bg-[#1f1e30]" : "bg-[#B7FE1A]"
                        }`}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#EEEEEE] pt-3 text-xs text-[#777777]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full border border-[#B7FE1A]" />
                Hari ini
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#B7FE1A]" />
                Sudah ada tugas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#1f1e30]" />
                Tanggal dipilih
              </span>
            </div>
          </div>

          <p className="text-xs leading-5 text-[#777777]">
            {deadline
              ? `Tanggal dipilih: ${formatCalendarDate(deadline)}`
              : "Pilih tanggal pada kalender. Tanggal yang sudah memiliki tugas tetap bisa dipilih."}
          </p>

          {deadline && (
            <div className="max-w-md rounded-xl border border-[#EEEEEE] bg-white p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#1f1e30]">
                  Tugas pada {formatCalendarDate(deadline)}
                </p>
                <span className="rounded-full bg-[#F5F5F4] px-2.5 py-1 text-xs text-[#555563]">
                  {selectedDateTasks.length} tugas
                </span>
              </div>

              {loadingScheduledTasks ? (
                <p className="text-xs text-[#777777]">Memuat jadwal tugas...</p>
              ) : selectedDateTasks.length > 0 ? (
                <div className="space-y-3">
                  {selectedDateTasks.map((task) => (
                    <div
                      key={task.id}
                      className="border-l-2 border-[#B7FE1A] pl-3"
                    >
                      <p className="text-sm font-medium text-[#1f1e30]">
                        {task.title}
                      </p>
                      <p className="mt-1 text-xs text-[#777777]">
                        {task.assignee_name} · {task.milestone_name}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#777777]">
                  Belum ada tugas pada tanggal ini.
                </p>
              )}
            </div>
          )}

          {projectId && loadingScheduledTasks && !deadline && (
            <p className="text-xs text-[#777777]">
              Memuat penanda deadline tugas pada proyek ini...
            </p>
          )}
        </div>

        {/* TOMBOL */}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => router.push("/dashboard/tasks")}
            disabled={saving}
            className={TEXT.secondaryButton}
          >
            Batal
          </button>

          <button
            type="submit"
            disabled={
              loading ||
              saving ||
              projects.length === 0 ||
              loadingMilestones ||
              loadingAssignees ||
              assignees.length === 0 ||
              !assignedToId
            }
            className={TEXT.primaryButton}
          >
            {saving ? "Menyimpan..." : "Tambah"}
          </button>
        </div>
      </form>
    </main>
  );
}
