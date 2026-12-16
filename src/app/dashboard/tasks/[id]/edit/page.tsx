"use client";

import {
  useEffect,
  useState,
  type FormEvent,
  type SelectHTMLAttributes,
} from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "../../../../../lib/supabase/client";
import { createActivityLog } from "../../../../../lib/activity-log";

type Project = {
  id: string;
  project_name: string;
  pic_id: string | null;
};

type Milestone = {
  id: string;
  project_id: string;
  name: string;
};

type User = {
  id: string;
  name: string;
  role: string;
};

type Task = {
  id: string;
  project_id: string;
  milestone_id: string | null;
  title: string;
  description: string | null;
  assigned_to: string | null;
  priority: string;
  status: string;
  deadline: string | null;
  client_visible: boolean;
};

const TEXT = {
  label: "block text-sm font-medium text-[#1f1e30]",
  input:
    "h-[54px] w-full rounded-xl border border-[#EEEEEE] bg-white px-4 text-sm text-[#1f1e30] outline-none transition-colors placeholder:text-[#999999] focus:border-[#1f1e30] disabled:cursor-not-allowed disabled:bg-[#f7f7f5] disabled:opacity-60",
  textarea:
    "min-h-[120px] w-full resize-y rounded-xl border border-[#EEEEEE] bg-white px-4 py-3 text-sm leading-6 text-[#1f1e30] outline-none transition-colors placeholder:text-[#999999] focus:border-[#1f1e30] disabled:cursor-not-allowed disabled:bg-[#f7f7f5] disabled:opacity-60",
  primaryButton:
    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-4 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]",
  secondaryButton:
    "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1f1e30] px-4 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]",
};

const fieldClass = "flex flex-col gap-2";

function isAllowedStaffStatusTransition(from: string, to: string) {
  return (from === "Pending" && to === "In Progress") ||
    (from === "In Progress" && ["Ditunda", "Completed"].includes(to)) ||
    (from === "Ditunda" && ["In Progress", "Completed"].includes(to));
}
const formClass =
  "flex max-w-5xl flex-col gap-6 rounded-2xl border border-[#EEEEEE] bg-white p-5 shadow-[0_2px_10px_rgba(31,30,48,0.04)] sm:p-8";

function BackLink() {
  return (
    <div className="mb-8 mt-2">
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

export default function EditTaskPage() {
  const router = useRouter();
  const params = useParams();
  const taskId = String(params.id);
  const [supabase] = useState(() => createClient());

  const [projects, setProjects] = useState<Project[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [users, setUsers] = useState<User[]>([]);

  const [projectId, setProjectId] = useState("");
  const [milestoneId, setMilestoneId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [status, setStatus] = useState("Pending");
  const [deadline, setDeadline] = useState("");
  const [clientVisible, setClientVisible] = useState(false);

  const [initialValues, setInitialValues] = useState<{
    projectId: string;
    milestoneId: string;
    title: string;
    description: string;
    assignedTo: string;
    priority: string;
    deadline: string;
    clientVisible: boolean;
    status: string;
  } | null>(null);

  const [userRole, setUserRole] = useState("");
  const [currentUserId, setCurrentUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMilestones, setLoadingMilestones] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Memuat data tugas dan memvalidasi hak akses Admin/Project Manager.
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

        if (!["Admin", "Project Manager", "Staff"].includes(profile.role)) {
          router.replace("/dashboard/tasks");
          return;
        }

        setUserRole(profile.role);
        setCurrentUserId(user.id);

        const { data: taskData, error: taskError } = await supabase
          .from("tasks")
          .select(
            "id, project_id, milestone_id, title, description, assigned_to, priority, status, deadline, client_visible",
          )
          .eq("id", taskId)
          .single();

        if (cancelled) return;

        if (taskError || !taskData) {
          setError(
            taskError
              ? `Data tugas gagal dimuat: ${taskError.message}`
              : "Data tugas tidak ditemukan.",
          );
          return;
        }

        const task = taskData as Task;

        // Staff hanya dapat mengubah status tugas yang ditugaskan langsung kepadanya.
        if (profile.role === "Staff") {
          if (task.assigned_to !== user.id) {
            setError("Kamu tidak memiliki akses untuk mengubah tugas ini.");
            return;
          }

          setTitle(task.title || "");
          setStatus(task.status || "Pending");
          setInitialValues({
            projectId: task.project_id,
            milestoneId: task.milestone_id || "",
            title: task.title || "",
            description: task.description || "",
            assignedTo: task.assigned_to || "",
            priority: task.priority || "Medium",
            deadline: task.deadline || "",
            clientVisible: Boolean(task.client_visible),
            status: task.status || "Pending",
          });
          return;
        }

        let projectsQuery = supabase
          .from("projects")
          .select("id, project_name, pic_id")
          .eq("is_archived", false);

        if (profile.role === "Project Manager") {
          projectsQuery = projectsQuery.eq("pic_id", user.id);
        }

        const [projectsResult, usersResult] = await Promise.all([
          projectsQuery.order("created_at", { ascending: false }),
          supabase
            .from("users")
            .select("id, name, role")
            .in("role", ["Project Manager", "Staff"])
            .order("name", { ascending: true }),
        ]);

        if (cancelled) return;

        if (projectsResult.error) {
          setError(`Data proyek gagal dimuat: ${projectsResult.error.message}`);
          return;
        }

        if (usersResult.error) {
          setError(`Data pengguna gagal dimuat: ${usersResult.error.message}`);
          return;
        }

        const availableProjects = (projectsResult.data || []) as Project[];
        const currentProject = availableProjects.find(
          (project) => String(project.id) === String(task.project_id),
        );

        if (!currentProject) {
          setError(
            "Kamu tidak memiliki akses untuk mengubah tugas pada proyek ini.",
          );
          return;
        }

        const availableUsers = (usersResult.data || []) as User[];
        const filteredUsers =
          profile.role === "Admin"
            ? availableUsers.filter((item) => item.role === "Project Manager" || item.role === "Staff")
            : availableUsers.filter(
                (item) =>
                  item.role === "Staff" ||
                  (item.role === "Project Manager" && item.id === user.id),
              );

        setProjects(availableProjects);
        setUsers(filteredUsers);
        setProjectId(task.project_id);
        setMilestoneId(task.milestone_id || "");
        setTitle(task.title || "");
        setDescription(task.description || "");
        setAssignedTo(task.assigned_to || "");
        setPriority(task.priority || "Medium");
        setStatus(task.status || "Pending");
        setDeadline(task.deadline || "");
        setClientVisible(Boolean(task.client_visible));
        setInitialValues({
          projectId: task.project_id,
          milestoneId: task.milestone_id || "",
          title: task.title || "",
          description: task.description || "",
          assignedTo: task.assigned_to || "",
          priority: task.priority || "Medium",
          deadline: task.deadline || "",
          clientVisible: Boolean(task.client_visible),
          status: task.status || "Pending",
        });
      } catch (loadError) {
        console.error("Load task error:", loadError);
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? `Terjadi kesalahan saat memuat data: ${loadError.message}`
              : "Terjadi kesalahan saat memuat data tugas.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadData();
    return () => {
      cancelled = true;
    };
  }, [taskId, router, supabase]);

  // Memuat milestone sesuai proyek yang dipilih.
  useEffect(() => {
    let cancelled = false;

    async function loadMilestones() {
      if (!projectId) {
        setMilestones([]);
        setLoadingMilestones(false);
        return;
      }

      setLoadingMilestones(true);
      const { data, error: milestoneError } = await supabase
        .from("milestones")
        .select("id, project_id, name")
        .eq("project_id", projectId)
        .order("sort_order", { ascending: true });

      if (cancelled) return;

      if (milestoneError) {
        setError(`Data tahapan proyek gagal dimuat: ${milestoneError.message}`);
        setMilestones([]);
      } else {
        setMilestones((data || []) as Milestone[]);
      }
      setLoadingMilestones(false);
    }

    loadMilestones();
    return () => {
      cancelled = true;
    };
  }, [projectId, supabase]);

  const hasChanges = initialValues
    ? projectId !== initialValues.projectId ||
      milestoneId !== initialValues.milestoneId ||
      title !== initialValues.title ||
      description !== initialValues.description ||
      assignedTo !== initialValues.assignedTo ||
      priority !== initialValues.priority ||
      deadline !== initialValues.deadline ||
      clientVisible !== initialValues.clientVisible ||
      (userRole === "Staff" && status !== initialValues.status)
    : false;

  function handleProjectChange(newProjectId: string) {
    setProjectId(newProjectId);
    setMilestoneId("");
    setError("");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || loading || !initialValues) return;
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

    if (userRole === "Staff") {
      const currentStatus = initialValues?.status || "Pending";

      if (!isAllowedStaffStatusTransition(currentStatus, status)) {
        setError("Perubahan status tugas tidak sesuai dengan alur yang diizinkan.");
        return;
      }
    }
    if (
      milestoneId &&
      !milestones.some(
        (milestone) =>
          String(milestone.id) === String(milestoneId) &&
          String(milestone.project_id) === String(projectId),
      )
    ) {
      setError("Tahapan yang dipilih tidak sesuai dengan proyek.");
      return;
    }

    if (assignedTo) {
      const selectedUser = users.find((item) => item.id === assignedTo);
      const validAssignee =
        selectedUser?.role === "Staff" ||
        (userRole === "Admin" && selectedUser?.role === "Project Manager") ||
        (userRole === "Project Manager" &&
          selectedUser?.role === "Project Manager" &&
          selectedUser.id === currentUserId);

      if (!validAssignee) {
        setError("Penanggung jawab tidak sesuai dengan hak akses akun Anda.");
        return;
      }
    }

    setSaving(true);

    try {
      if (userRole === "Staff") {
        const { data: updatedTask, error: statusError } = await supabase
          .from("tasks")
          .update({ status })
          .eq("id", taskId)
          .eq("assigned_to", currentUserId)
          .select("id, project_id, title, status")
          .single();

        if (statusError || !updatedTask) {
          setError(
            statusError
              ? `Status tugas gagal diperbarui: ${statusError.message}`
              : "Tugas tidak ditemukan atau bukan tanggung jawabmu.",
          );
          return;
        }

        try {
          const { error: logError } = await createActivityLog({
            action: "UPDATE_TASK",
            description: `Mengubah status tugas "${updatedTask.title}" menjadi ${updatedTask.status}`,
            projectId: updatedTask.project_id,
            metadata: {
              task_id: updatedTask.id,
              changed_field: "status",
              new_status: updatedTask.status,
            },
          });
          if (logError) console.error("Activity log error:", logError);
        } catch (logError) {
          console.error("Activity log exception:", logError);
        }

        window.location.assign("/dashboard/tasks?success=updated");
        return;
      }

      const { data: oldTask, error: oldTaskError } = await supabase
        .from("tasks")
        .select("id, project_id, milestone_id, title, description, assigned_to, priority, deadline, client_visible")
        .eq("id", taskId)
        .single();

      if (oldTaskError || !oldTask) {
        setError(
          oldTaskError
            ? `Data tugas sebelumnya gagal dimuat: ${oldTaskError.message}`
            : "Data tugas sebelumnya tidak ditemukan.",
        );
        return;
      }

      const newTaskData = {
        project_id: projectId,
        milestone_id: milestoneId || null,
        title: title.trim(),
        description: description.trim() || null,
        assigned_to: assignedTo || null,
        priority,
        deadline: deadline || null,
        client_visible: clientVisible,
      };

      const { data: updatedTask, error: updateError } = await supabase
        .from("tasks")
        .update(newTaskData)
        .eq("id", taskId)
        .select("id, project_id, title, assigned_to, priority, deadline")
        .single();

      if (updateError) {
        setError(`Tugas gagal diperbarui: ${updateError.message}`);
        return;
      }

      if (!updatedTask) {
        setError("Data tugas tidak ditemukan setelah diperbarui.");
        return;
      }

      try {
        const { error: logError } = await createActivityLog({
          action: "UPDATE_TASK",
          description: `Mengubah tugas "${updatedTask.title}"`,
          projectId: updatedTask.project_id,
          metadata: {
            task_id: updatedTask.id,
            old_data: {
              project_id: oldTask.project_id,
              milestone_id: oldTask.milestone_id,
              title: oldTask.title,
              description: oldTask.description,
              assigned_to: oldTask.assigned_to,
              priority: oldTask.priority,
              deadline: oldTask.deadline,
            },
            new_data: newTaskData,
          },
        });

        if (logError) console.error("Activity log error:", logError);
      } catch (logError) {
        console.error("Activity log exception:", logError);
      }

      window.location.assign(
        `/dashboard/tasks?success=updated&expanded=${encodeURIComponent(projectId)}`,
      );
    } catch (submitError) {
      console.error("Update task error:", submitError);
      setError(
        submitError instanceof Error
          ? `Terjadi kesalahan: ${submitError.message}`
          : "Terjadi kesalahan saat memperbarui tugas.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (!loading && !initialValues) {
    return (
      <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
        <BackLink />
        <div
          role="alert"
          className="max-w-4xl rounded-xl border border-red-200 bg-[#fce2d3] px-4 py-3 text-sm text-red-700"
        >
          {error || "Data tugas tidak dapat dimuat."}
        </div>
      </main>
    );
  }

  if (userRole === "Staff") {
    return (
      <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
        <BackLink />
        {error && (
          <div role="alert" className="mb-6 max-w-4xl rounded-xl border border-red-200 bg-[#fce2d3] px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className={formClass}>
          <div>
            <h1 className="text-lg font-semibold text-[#1f1e30]">Perbarui Status Tugas</h1>
            <p className="mt-1 text-sm text-[#777777]">
              Perbarui status sesuai perkembangan pekerjaan yang sedang kamu kerjakan.
            </p>
          </div>
          <div className={fieldClass}>
            <label className={TEXT.label}>Nama Tugas</label>
            <div className="rounded-xl border border-[#EEEEEE] bg-[#f7f7f5] px-4 py-4 text-sm text-[#1f1e30]">
              {title}
            </div>
          </div>
          <div className={fieldClass}>
            <label htmlFor="taskStatus" className={TEXT.label}>Status Tugas</label>
            <CustomSelect
              id="taskStatus"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              disabled={loading || saving}
              required
            >
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Ditunda">Ditunda</option>
              <option value="Completed">Completed</option>
            </CustomSelect>
            <p className="text-xs leading-5 text-[#777777]">
              Status milestone akan diperbarui otomatis berdasarkan status seluruh tugas di dalamnya.
            </p>
          </div>
          <div className="flex flex-col-reverse gap-3 pt-5 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => router.push("/dashboard/tasks")} disabled={loading || saving} className={TEXT.secondaryButton}>
              Batal
            </button>
            <button type="submit" disabled={loading || saving || !hasChanges} className={TEXT.primaryButton}>
              {saving ? "Menyimpan..." : "Simpan Status"}
            </button>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
      <BackLink />

      {error && (
        <div
          role="alert"
          className="mb-6 max-w-4xl rounded-xl border border-red-200 bg-[#fce2d3] px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className={formClass}>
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
            <option value="" disabled hidden>Pilih proyek</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.project_name}
              </option>
            ))}
          </CustomSelect>
        </div>

        <div className={fieldClass}>
          <label htmlFor="milestone" className={TEXT.label}>Milestone</label>
          <CustomSelect
            id="milestone"
            value={milestoneId}
            onChange={(e) => setMilestoneId(e.target.value)}
            disabled={!projectId || loadingMilestones || saving}
          >
            <option value="">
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
            disabled={loading || saving}
          />
        </div>

        <div className={fieldClass}>
          <label htmlFor="description" className={TEXT.label}>Deskripsi Tugas</label>
          <textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            placeholder="Jelaskan pekerjaan yang perlu dilakukan..."
            className={TEXT.textarea}
            disabled={loading || saving}
          />
        </div>

        <div className={fieldClass}>
          <label htmlFor="assignedTo" className={TEXT.label}>Penanggung Jawab</label>
          <CustomSelect
            id="assignedTo"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            disabled={loading || saving}
          >
            <option value="">Pilih penanggung jawab</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
                {user.id === currentUserId && user.role === "Project Manager"
                  ? " — Saya (Project Manager)"
                  : ` — ${user.role}`}
              </option>
            ))}
          </CustomSelect>
        </div>

        <div className={fieldClass}>
          <label htmlFor="deadline" className={TEXT.label}>Tenggat Waktu</label>
          <input
            id="deadline"
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            onClick={(e) => {
              const input = e.currentTarget;
              if (typeof input.showPicker === "function") input.showPicker();
            }}
            disabled={loading || saving}
            className={`${TEXT.input} cursor-pointer pr-4 [color-scheme:light]`}
          />
        </div>

        <div className="rounded-xl border border-[#EEEEEE] p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={clientVisible}
              onChange={(e) => setClientVisible(e.target.checked)}
              disabled={loading || saving}
              className="mt-1 h-4 w-4 rounded border-[#D1D5DB] accent-[#B7FE1A]"
            />
            <span className="flex flex-col gap-1">
              <span className="text-sm font-medium text-[#1f1e30]">Tampilkan tugas kepada klien</span>
              <span className="text-xs leading-5 text-[#777777]">
                Jika dinonaktifkan, tugas tidak ditampilkan pada halaman publik proyek.
                Pengaturan ini tidak mengubah status tugas.
              </span>
            </span>
          </label>
        </div>

        <div className="flex flex-col-reverse gap-3 pt-5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => router.push("/dashboard/tasks")}
            disabled={loading || saving}
            className={TEXT.secondaryButton}
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={loading || saving || !hasChanges || loadingMilestones}
            className={TEXT.primaryButton}
          >
            {saving ? "Menyimpan..." : "Simpan"}
          </button>
        </div>
      </form>
    </main>
  );
}
