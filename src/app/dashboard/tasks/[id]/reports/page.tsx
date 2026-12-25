"use client";

import { useCallback, useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "../../../../../lib/supabase/client";
import { createActivityLog } from "../../../../../lib/activity-log";
import { useQueryClient } from "@tanstack/react-query";

type Task = {
  id: number;
  title: string | null;
  description: string | null;
  status: string | null;
  client_visible: boolean;
  assigned_to: string | null;
  project_id: number | string;
  projects: {
    project_name: string | null;
    pic_id: string | null;
  } | null;
};

type TaskReportReview = {
  report_id: string;
  review_status: string;
  feedback: string | null;
  reviewed_by: string | null;
  updated_at: string;
};

type TaskReport = {
  id: string;
  task_id: number;
  content: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  creatorName: string;
  creatorRole: string;
  image_path: string | null;
  image_url: string | null;
  file_path: string | null;
  file_name: string | null;
  file_url: string | null;
  client_visible: boolean;
};

const TEXT = {
  secondaryButton:
    "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1f1e30] px-4 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]",
};

export default function TaskReportsPage() {
  const router = useRouter();
  const params = useParams();
  const taskId = Number(params.id);
  const queryClient = useQueryClient();

  const [supabase] = useState(() => createClient());

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusDraft, setStatusDraft] = useState("Belum Dimulai");

  const [task, setTask] = useState<Task | null>(null);
  const [reports, setReports] = useState<TaskReport[]>([]);
  const [reviews, setReviews] = useState<Record<string, TaskReportReview>>({});
  const [reviewDrafts, setReviewDrafts] = useState<
    Record<string, { status: string; feedback: string }>
  >({});
  const [savingReviewId, setSavingReviewId] = useState<string | null>(null);
  const [savingVisibilityId, setSavingVisibilityId] = useState<string | null>(
    null,
  );
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);

  const [currentUserId, setCurrentUserId] = useState("");
  const [role, setRole] = useState("");

  const [content, setContent] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [existingImagePath, setExistingImagePath] = useState<string | null>(
    null,
  );
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);
  const [removeExistingImage, setRemoveExistingImage] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [existingFilePath, setExistingFilePath] = useState<string | null>(null);
  const [existingFileName, setExistingFileName] = useState<string | null>(null);
  const [existingFileUrl, setExistingFileUrl] = useState<string | null>(null);
  const [removeExistingFile, setRemoveExistingFile] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Notifikasi otomatis hilang setelah 3 detik.
  useEffect(() => {
    if (!successMessage && !errorMessage) return;

    const timeout = setTimeout(() => {
      setSuccessMessage("");
      setErrorMessage("");
    }, 3000);

    return () => clearTimeout(timeout);
  }, [successMessage, errorMessage]);

  const isAdmin = role === "Admin";
  const isStaff = role === "Staff";
  const isProjectManager = role === "Project Manager";

  // Task terkunci jika laporannya sudah disetujui PM/Admin.
  const hasApprovedReport = reports.some(
    (report) => reviews[report.id]?.review_status === "Disetujui",
  );

  // Staff hanya dapat membuat laporan jika task belum memiliki laporan.
  const canCreateReport =
    isStaff && task?.assigned_to === currentUserId && reports.length === 0;

  const canUpdateTaskStatus =
    isStaff && task?.assigned_to === currentUserId && !hasApprovedReport;

  // Alur perubahan status yang dapat dilakukan Staff.
  const isAllowedStaffStatusTransition = (from: string, to: string) =>
    from === "Belum Dimulai" && to === "Berjalan";

  const canManageReport = (report: TaskReport) =>
    isStaff &&
    report.created_by === currentUserId &&
    task?.assigned_to === currentUserId &&
    reviews[report.id]?.review_status !== "Disetujui";

  const editableReport = reports.find((report) => canManageReport(report));

  const hasEditChanges = editingId
    ? (() => {
        const originalReport = reports.find(
          (report) => report.id === editingId,
        );
        return originalReport
          ? content.trim() !== originalReport.content ||
              !!selectedImage ||
              removeExistingImage ||
              !!selectedFile ||
              removeExistingFile
          : false;
      })()
    : false;

  const fetchReports = useCallback(async () => {
    const { data, error } = await supabase
      .from("task_reports")
      .select(
        "id, task_id, content, created_by, created_at, updated_at, image_path, file_path, file_name, client_visible",
      )
      .eq("task_id", taskId)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const reportData = data ?? [];
    const reportIds = reportData.map((report) => report.id);
    const userIds = [...new Set(reportData.map((report) => report.created_by))];
    const imageReports = reportData.filter((report) => Boolean(report.image_path));
    const fileReports = reportData.filter((report) => Boolean(report.file_path));

    // Ambil profil pembuat dan data peninjauan terlebih dahulu.
    // Signed URL lampiran dimuat di latar belakang agar tidak menahan halaman.
    const [usersResult, reviewsResult] = await Promise.all([
      userIds.length
        ? supabase.from("users").select("id, name, role").in("id", userIds)
        : Promise.resolve({ data: [], error: null }),
      reportIds.length
        ? supabase
            .from("task_report_reviews")
            .select(
              "report_id, review_status, feedback, reviewed_by, updated_at",
            )
            .in("report_id", reportIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    // Profil boleh gagal tanpa menggagalkan tampilan laporan; gunakan fallback nama.
    const users = usersResult.error ? [] : (usersResult.data ?? []);
    if (reviewsResult.error) throw reviewsResult.error;

    const usersById = new Map(users.map((user) => [user.id, user]));

    const formattedReports: TaskReport[] = reportData.map((report) => {
      const creator = usersById.get(report.created_by);

      return {
        ...report,
        image_url: null,
        file_url: null,
        creatorName: creator?.name || "Pengguna",
        creatorRole: creator?.role || "",
      };
    });

    setReports(formattedReports);

    const reviewMap: Record<string, TaskReportReview> = {};
    (reviewsResult.data ?? []).forEach((review) => {
      reviewMap[review.report_id] = review as TaskReportReview;
    });
    setReviews(reviewMap);
    setReviewDrafts(
      Object.fromEntries(
        reportIds.map((id) => {
          const review = reviewMap[id];
          return [
            id,
            {
              status: review?.review_status ?? "Belum Ditinjau",
              feedback: review?.feedback ?? "",
            },
          ];
        }),
      ),
    );

    // Lampiran tidak boleh menahan loading utama. URL akan diisi setelah tersedia.
    if (imageReports.length || fileReports.length) {
      void Promise.all([
        imageReports.length
          ? supabase.storage
              .from("task-report-images")
              .createSignedUrls(
                imageReports.map((report) => report.image_path!),
                300,
              )
          : Promise.resolve({ data: [], error: null }),
        fileReports.length
          ? supabase.storage
              .from("task-report-files")
              .createSignedUrls(
                fileReports.map((report) => report.file_path!),
                300,
              )
          : Promise.resolve({ data: [], error: null }),
      ])
        .then(([imagesResult, filesResult]) => {
          if (imagesResult.error) {
            console.error("Gagal membuat URL gambar laporan:", imagesResult.error);
          }
          if (filesResult.error) {
            console.error("Gagal membuat URL file laporan:", filesResult.error);
          }

          const imageUrlsByPath = new Map(
            (imagesResult.data ?? []).map((item) => [item.path, item.signedUrl]),
          );
          const fileUrlsByPath = new Map(
            (filesResult.data ?? []).map((item) => [item.path, item.signedUrl]),
          );

          setReports((currentReports) =>
            currentReports.map((report) => ({
              ...report,
              image_url: report.image_path
                ? imageUrlsByPath.get(report.image_path) ?? report.image_url
                : null,
              file_url: report.file_path
                ? fileUrlsByPath.get(report.file_path) ?? report.file_url
                : null,
            })),
          );
        })
        .catch((error) => {
          console.error("Gagal memuat URL lampiran laporan:", error);
        });
    }

  }, [supabase, taskId]);

  const loadData = useCallback(async () => {
    if (!Number.isSafeInteger(taskId) || taskId <= 0) {
      setErrorMessage("ID tugas tidak valid.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setErrorMessage(
          "Sesi pengguna tidak ditemukan. Silakan login kembali.",
        );
        return;
      }

      setCurrentUserId(user.id);

      // Setelah identitas sesi didapat, profil dan tugas dapat dimuat bersamaan.
      const [profileResult, taskResult] = await Promise.all([
        supabase
          .from("users")
          .select("role")
          .eq("id", user.id)
          .single(),
        supabase
          .from("tasks")
          .select(
            `
            id,
            title,
            description,
            status,
            client_visible,
            assigned_to,
            project_id,
            projects (
              project_name,
              pic_id
            )
          `,
          )
          .eq("id", taskId)
          .single(),
      ]);

      const { data: profile, error: profileError } = profileResult;
      const { data: taskData, error: taskError } = taskResult;

      if (profileError || !profile) {
        setErrorMessage("Data pengguna tidak ditemukan.");
        return;
      }

      if (!["Admin", "Project Manager", "Staff"].includes(profile.role)) {
        setErrorMessage("Kamu tidak memiliki akses ke halaman ini.");
        return;
      }

      setRole(profile.role);

      if (taskError || !taskData) {
        setErrorMessage(
          "Tugas tidak ditemukan atau kamu tidak memiliki akses.",
        );
        return;
      }

      const normalizedTask = taskData as unknown as Task;

      if (
        profile.role === "Project Manager" &&
        normalizedTask.projects?.pic_id !== user.id
      ) {
        setErrorMessage("Kamu tidak memiliki akses ke tugas ini.");
        return;
      }

      if (profile.role === "Staff" && normalizedTask.assigned_to !== user.id) {
        setErrorMessage("Tugas ini bukan tugas yang ditugaskan kepadamu.");
        return;
      }

      setTask(normalizedTask);
      setStatusDraft(normalizedTask.status || "Belum Dimulai");

      await fetchReports();
    } catch (error) {
      console.error("Gagal memuat laporan tugas:", error);

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat memuat laporan.",
      );
    } finally {
      setLoading(false);
    }
  }, [supabase, taskId, fetchReports]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleStatusUpdate(nextStatus = statusDraft) {
    if (!task || savingStatus) return;

    if (hasApprovedReport) {
      setErrorMessage(
        "Status tugas tidak dapat diubah karena laporan sudah disetujui PM/Admin.",
      );
      return;
    }

    if (!canUpdateTaskStatus) return;

    // Gulir ke atas agar notifikasi hasil penyimpanan langsung terlihat.
    window.scrollTo({ top: 0, behavior: "smooth" });

    // Status NULL diperlakukan sebagai Belum Dimulai, sesuai tampilan.
    const currentStatus = task.status || "Belum Dimulai";

    // Staff hanya dapat mengubah status dari Belum Dimulai menjadi Berjalan.
    // Status Selesai ditetapkan saat laporan disetujui PM/Admin.
    if (
      isStaff &&
      !isAllowedStaffStatusTransition(currentStatus, nextStatus)
    ) {
      setErrorMessage(
        "Perubahan status tugas tidak sesuai dengan alur yang diizinkan.",
      );
      return;
    }

    if (
      !["Belum Dimulai", "Berjalan", "Selesai"].includes(nextStatus)
    ) {
      setErrorMessage("Status tugas tidak valid.");
      return;
    }

    if (nextStatus === (task.status || "Belum Dimulai")) {
      setSuccessMessage("");
      setErrorMessage("");
      return;
    }

    setSavingStatus(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      let updateQuery = supabase
        .from("tasks")
        .update({
          status: nextStatus,
          // Tugas otomatis ditampilkan kepada klien ketika mulai dikerjakan.
          // Status lain tidak mengubah pilihan visibilitas.
          ...(nextStatus === "Berjalan" ? { client_visible: true } : {}),
        })
        .eq("id", task.id);

      if (isStaff) {
        updateQuery = updateQuery.eq("assigned_to", currentUserId);

        // Jika status di database masih NULL, cocokkan dengan NULL,
        // bukan dengan "Belum Dimulai" yang hanya nilai default di tampilan.
        updateQuery = task.status
          ? updateQuery.eq("status", task.status)
          : updateQuery.is("status", null);
      }

      const { data: updatedTask, error: updateError } = await updateQuery
        .select("id, project_id, title, status, client_visible")
        .single();

      if (updateError || !updatedTask) {
        throw updateError || new Error("Status tugas gagal diperbarui.");
      }

      setTask((current) =>
        current
          ? {
              ...current,
              status: updatedTask.status,
              client_visible: updatedTask.client_visible,
            }
          : current,
      );
      setStatusDraft(updatedTask.status || "Belum Dimulai");

      // Activity log perubahan task dicatat oleh trigger database
      // trigger_task_activity melalui fungsi log_task_activity().
      // Jangan panggil create_activity_log() lagi di sini agar tidak tercatat
      // dua kali dan tidak terkena validasi RPC yang terpisah.
      await queryClient.invalidateQueries({ queryKey: ["tasks"] });

      setSuccessMessage("Status tugas berhasil diperbarui.");
    } catch (error: any) {
      console.error("GAGAL UPDATE STATUS:", error);
      console.error("ERROR MESSAGE:", error?.message);
      console.error("ERROR CODE:", error?.code);
      console.error("ERROR DETAILS:", error?.details);
      console.error("ERROR HINT:", error?.hint);
      console.error(
        "ERROR JSON:",
        JSON.stringify(error, Object.getOwnPropertyNames(error)),
      );

      setErrorMessage(error?.message || "Gagal memperbarui status tugas.");
    } finally {
      setSavingStatus(false);
    }
  }

  async function handleReviewSave(report: TaskReport) {
    if ((!isAdmin && !isProjectManager) || savingReviewId) return;

    const draft = reviewDrafts[report.id];
    if (!draft) return;

    // Status awal "Belum Ditinjau" bukan pilihan keputusan PM/Admin.
    if (!["Perlu Perbaikan", "Disetujui"].includes(draft.status)) {
      setErrorMessage(
        "Pilih status peninjauan: Perlu Perbaikan atau Disetujui.",
      );
      return;
    }

    setSavingReviewId(report.id);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      // Ambil identitas sesi terbaru agar reviewed_by selalu sesuai auth.uid().
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw authError || new Error("Sesi pengguna tidak ditemukan. Silakan login kembali.");
      }

      // PM hanya boleh meninjau laporan pada proyek yang PIC-nya adalah dirinya.
      if (isProjectManager && task?.projects?.pic_id !== user.id) {
        throw new Error("Kamu bukan Project Manager/PIC untuk proyek tugas ini.");
      }

      const payload = {
        report_id: report.id,
        review_status: draft.status,
        feedback: draft.feedback.trim() || null,
        reviewed_by: user.id,
        updated_at: new Date().toISOString(),
      };

      // Hindari UPSERT untuk baris yang sudah ada.
      // UPSERT menjalankan jalur INSERT ... ON CONFLICT yang tetap dapat
      // terkena pemeriksaan INSERT RLS. Jika review sudah ada, lakukan UPDATE.
      const existingReview = reviews[report.id];

      const reviewQuery = existingReview
        ? supabase
            .from("task_report_reviews")
            .update({
              review_status: payload.review_status,
              feedback: payload.feedback,
              reviewed_by: payload.reviewed_by,
              updated_at: payload.updated_at,
            })
            .eq("report_id", report.id)
        : supabase
            .from("task_report_reviews")
            .insert(payload);

      const { data, error } = await reviewQuery
        .select("report_id, review_status, feedback, reviewed_by, updated_at")
        .single();

      if (error) throw error;

      const previousReviewStatus =
        reviews[report.id]?.review_status ?? "Belum Ditinjau";

      setReviews((prev) => ({
        ...prev,
        [report.id]: data as TaskReportReview,
      }));

      // Sinkronkan tampilan lokal dengan trigger database ketika status berubah.
      // Jika status tetap Disetujui, pertahankan pilihan visibilitas manual PM/Admin.
      if (previousReviewStatus !== draft.status) {
        setReports((prev) =>
          prev.map((item) =>
            item.id === report.id
              ? { ...item, client_visible: draft.status === "Disetujui" }
              : item,
          ),
        );
      }

      // Jika laporan disetujui, ubah status task menjadi Selesai.
      if (draft.status === "Disetujui") {
        setTask((prev) => (prev ? { ...prev, status: "Selesai" } : prev));

        await queryClient.invalidateQueries({
          queryKey: ["tasks"],
        });
      }

      setSuccessMessage("Peninjauan berhasil disimpan.");

      setEditingReviewId(null);

      // Scroll ke atas setelah laporan berhasil disetujui.
      if (draft.status === "Disetujui") {
        window.scrollTo({
          top: 0,
          behavior: "smooth",
        });
      }
    } catch (error) {
      console.error("Gagal menyimpan peninjauan laporan:", error);

      setErrorMessage(
        error instanceof Error ? error.message : "Gagal menyimpan peninjauan.",
      );
    } finally {
      setSavingReviewId(null);
    }
  }

  async function handleVisibilityToggle(report: TaskReport) {
    if ((!isAdmin && !isProjectManager) || savingVisibilityId) return;

    if (reviews[report.id]?.review_status !== "Disetujui") {
      setErrorMessage(
        "Hanya laporan yang disetujui yang dapat ditampilkan kepada klien.",
      );
      return;
    }

    const nextVisibility = !report.client_visible;
    setSavingVisibilityId(report.id);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const { data, error } = await supabase
        .from("task_reports")
        .update({ client_visible: nextVisibility })
        .eq("id", report.id)
        .select("id, client_visible")
        .single();

      if (error || !data) {
        throw error || new Error("Visibilitas laporan gagal diperbarui.");
      }

      setReports((prev) =>
        prev.map((item) =>
          item.id === report.id
            ? { ...item, client_visible: data.client_visible }
            : item,
        ),
      );

      const { error: logError } = await createActivityLog({
        action: "UPDATE_TASK",
        description: `${data.client_visible ? "Menampilkan" : "Menyembunyikan"} laporan tugas kepada klien`,
        projectId: task?.project_id,
        metadata: {
          task_id: taskId,
          report_id: report.id,
          client_visible: data.client_visible,
        },
      });

      if (logError) {
        console.error(
          "Gagal mencatat perubahan visibilitas laporan:",
          logError,
        );
      }

      setSuccessMessage(
        data.client_visible
          ? "Laporan berhasil ditampilkan kepada klien."
          : "Laporan berhasil disembunyikan dari klien.",
      );
    } catch (error) {
      console.error("Gagal mengubah visibilitas laporan:", error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal mengubah visibilitas laporan.",
      );
    } finally {
      setSavingVisibilityId(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!content.trim() || saving || !currentUserId) return;

    if (!canCreateReport && !editingId) return;

    // Staff hanya mengirim laporan saat task sedang Berjalan.
    if (isStaff && !editingId && task?.status !== "Berjalan") {
      setErrorMessage(
        "Tugas harus berstatus Berjalan sebelum laporan dikirim.",
      );
      return;
    }

    setSaving(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const existingReport = editingId
        ? reports.find((report) => report.id === editingId)
        : null;
      if (editingId && (!existingReport || !canManageReport(existingReport))) {
        setErrorMessage("Kamu tidak memiliki izin mengubah laporan ini.");
        return;
      }

      let uploadedImagePath: string | null = existingReport?.image_path ?? null;
      if (selectedImage) {
        const extension =
          selectedImage.name.split(".").pop()?.toLowerCase() || "jpg";
        const safeExtension = ["jpg", "jpeg", "png", "webp"].includes(extension)
          ? extension
          : "jpg";
        uploadedImagePath = `${currentUserId}/${taskId}/${crypto.randomUUID()}.${safeExtension}`;
        const { error: uploadError } = await supabase.storage
          .from("task-report-images")
          .upload(uploadedImagePath, selectedImage, {
            upsert: false,
            contentType: selectedImage.type,
          });
        if (uploadError) throw uploadError;
      } else if (removeExistingImage) {
        uploadedImagePath = null;
      }

      let uploadedFilePath: string | null = existingReport?.file_path ?? null;
      let uploadedFileName: string | null = existingReport?.file_name ?? null;

      if (selectedFile) {
        const safeFileName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        uploadedFilePath = `${currentUserId}/${taskId}/${crypto.randomUUID()}-${safeFileName}`;
        uploadedFileName = selectedFile.name;

        const { error: fileUploadError } = await supabase.storage
          .from("task-report-files")
          .upload(uploadedFilePath, selectedFile, {
            upsert: false,
            contentType: selectedFile.type || "application/octet-stream",
          });

        if (fileUploadError) throw fileUploadError;
      } else if (removeExistingFile) {
        uploadedFilePath = null;
        uploadedFileName = null;
      }

      if (editingId) {
        const { error } = await supabase
          .from("task_reports")
          .update({
            content: content.trim(),
            image_path: uploadedImagePath,
            file_path: uploadedFilePath,
            file_name: uploadedFileName,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingId);
        if (error) throw error;
        if (
          existingReport?.image_path &&
          existingReport.image_path !== uploadedImagePath
        ) {
          const { error: oldImageError } = await supabase.storage
            .from("task-report-images")
            .remove([existingReport.image_path]);
          if (oldImageError)
            console.error("Gagal menghapus gambar lama:", oldImageError);
        }

        if (
          existingReport?.file_path &&
          existingReport.file_path !== uploadedFilePath
        ) {
          const { error: oldFileError } = await supabase.storage
            .from("task-report-files")
            .remove([existingReport.file_path]);
          if (oldFileError)
            console.error("Gagal menghapus file lama:", oldFileError);
        }
        setSuccessMessage("Laporan berhasil diperbarui.");
      } else {
        const { data: newReport, error } = await supabase
          .from("task_reports")
          .insert({
            task_id: taskId,
            content: content.trim(),
            created_by: currentUserId,
            image_path: uploadedImagePath,
            file_path: uploadedFilePath,
            file_name: uploadedFileName,
          })
          .select("id")
          .single();

        if (error || !newReport) {
          if (uploadedImagePath)
            await supabase.storage
              .from("task-report-images")
              .remove([uploadedImagePath]);
          if (uploadedFilePath)
            await supabase.storage
              .from("task-report-files")
              .remove([uploadedFilePath]);
          throw error || new Error("Laporan gagal ditambahkan.");
        }

        // Catat penambahan laporan melalui frontend, bukan trigger SQL.
        try {
          const taskTitle = task?.title?.trim() || "Tanpa Judul";
          const { error: logError } = await createActivityLog({
            action: "CREATE_TASK_REPORT",
            description: `Menambahkan laporan pada tugas "${taskTitle}".`,
            projectId: task?.project_id,
            metadata: {
              task_id: taskId,
              task_title: taskTitle,
              report_id: newReport.id,
            },
          });

          if (logError) {
            console.error("Gagal mencatat aktivitas penambahan laporan:", logError);
          }
        } catch (logError) {
          console.error("Gagal mencatat aktivitas penambahan laporan:", logError);
        }

        setSuccessMessage("Laporan berhasil ditambahkan.");
      }

      setContent("");
      setEditingId(null);
      setSelectedImage(null);
      setImagePreview(null);
      setExistingImagePath(null);
      setExistingImageUrl(null);
      setRemoveExistingImage(false);
      setSelectedFile(null);
      setExistingFilePath(null);
      setExistingFileName(null);
      setExistingFileUrl(null);
      setRemoveExistingFile(false);

      window.scrollTo({ top: 0, behavior: "smooth" });
      await fetchReports();
    } catch (error) {
      console.error("Gagal menyimpan laporan:", error);

      setErrorMessage(
        error instanceof Error ? error.message : "Gagal menyimpan laporan.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(report: TaskReport) {
    if (!canManageReport(report)) return;

    setEditingId(report.id);
    setContent(report.content);
    setSelectedImage(null);
    setImagePreview(null);
    setExistingImagePath(report.image_path);
    setExistingImageUrl(report.image_url);
    setRemoveExistingImage(false);
    setSelectedFile(null);
    setExistingFilePath(report.file_path);
    setExistingFileName(report.file_name);
    setExistingFileUrl(report.file_url);
    setRemoveExistingFile(false);
    setErrorMessage("");
    setSuccessMessage("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setContent("");
    setSelectedImage(null);
    setImagePreview(null);
    setExistingImagePath(null);
    setExistingImageUrl(null);
    setRemoveExistingImage(false);
    setSelectedFile(null);
    setExistingFilePath(null);
    setExistingFileName(null);
    setExistingFileUrl(null);
    setRemoveExistingFile(false);
    setErrorMessage("");
  }

  if (loading) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-[#f7f7f5]">
        <p className="text-sm text-[#777777]">Memuat laporan tugas...</p>
      </main>
    );
  }

  if (!task) {
    return (
      <main className="min-h-screen bg-[#f7f7f5] px-5 py-8 sm:px-7">
        <div className="mx-auto max-w-3xl rounded-2xl border border-[#EEEEEE] bg-white p-6">
          <p className="text-sm text-red-600">
            {errorMessage || "Tugas tidak ditemukan."}
          </p>

          <Link
            href="/dashboard/tasks"
            className="mt-5 inline-flex text-sm font-medium text-[#65A30D] hover:text-[#4D7C0F]"
          >
            Kembali ke Daftar Tugas
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f7f5] px-5 py-6 text-[#1f1e30] sm:px-7 lg:px-8">
      {/* TOMBOL KEMBALI — disamakan dengan halaman Tambah Tugas */}
      <div className="mb-6">
        <Link
          href={`/dashboard/tasks?expanded=${task.project_id}`}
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

      <div className="max-w-5xl">
        {/* NOTIFIKASI */}
        {successMessage && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-[#D9EAB5] bg-[#F1FFCC] px-4 py-3 text-sm font-medium text-[#1f1e30]"
          >
            {successMessage}
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
          >
            {errorMessage}
          </div>
        )}

        {/* INFORMASI TUGAS DAN FORM LAPORAN */}
        <section className="mb-6 rounded-2xl border border-[#EEEEEE] bg-white p-5 shadow-[0_2px_10px_rgba(31,30,48,0.04)] sm:p-8">
          <div className="flex flex-col gap-2">
            <label className="block text-sm font-medium text-[#1f1e30]">
              Nama Tugas
            </label>
            <div className="flex min-h-[54px] w-full items-center rounded-xl border border-[#EEEEEE] bg-[#f7f7f5] px-4 py-3 text-sm text-[#1f1e30]">
              {task.title || "-"}
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2">
            <label className="block text-sm font-medium text-[#1f1e30]">
              Deskripsi Tugas
            </label>
            <div className="min-h-[120px] w-full whitespace-pre-wrap rounded-xl border border-[#EEEEEE] bg-[#f7f7f5] px-4 py-3 text-sm leading-6 text-[#1f1e30]">
              {task.description || "Tidak ada deskripsi tugas."}
            </div>
          </div>

          {isStaff && (
            <div className="mt-6">
              <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-[#1f1e30]">
                    Status Pengerjaan
                  </p>
                  <span
                    className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${
                      task.status === "Selesai"
                        ? "bg-[#DCE8F2] text-[#1f1e30]"
                        : task.status === "Berjalan"
                          ? "bg-[#E8F5C8] text-[#1f1e30]"
                          : "bg-[#F1F1EF] text-[#666666]"
                    }`}
                  >
                    {task.status || "Belum Dimulai"}
                  </span>
                </div>

                <div className="my-4 border-t border-[#EEEEEE]" />

                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1f1e30]">
                      Mulai mengerjakan tugas
                    </p>
                    <p className="mt-1 text-xs leading-5 text-[#777777]">
                      {task.status === "Selesai"
                        ? "Tugas telah selesai setelah laporan disetujui."
                        : task.status === "Berjalan"
                          ? "Tugas sedang dikerjakan. Status akan berubah menjadi Selesai setelah laporan disetujui."
                          : "Aktifkan ketika kamu mulai mengerjakan tugas ini."}
                    </p>
                  </div>

                  <label
                    className={`relative inline-flex shrink-0 items-center ${
                      canUpdateTaskStatus &&
                      !savingStatus &&
                      (task.status || "Belum Dimulai") === "Belum Dimulai"
                        ? "cursor-pointer"
                        : "cursor-not-allowed"
                    }`}
                  >
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label="Mulai mengerjakan tugas"
                      checked={task.status === "Berjalan" || task.status === "Selesai"}
                      onChange={(event) => {
                        if (event.target.checked) {
                          handleStatusUpdate("Berjalan");
                        }
                      }}
                      disabled={
                        !canUpdateTaskStatus ||
                        savingStatus ||
                        (task.status || "Belum Dimulai") !== "Belum Dimulai"
                      }
                      className="peer sr-only"
                    />
                    <span className="h-7 w-12 rounded-full bg-[#D1D5DB] transition-colors peer-checked:bg-[#B7FE1A] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#65A30D] peer-disabled:opacity-100" />
                    <span className="pointer-events-none absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5" />
                  </label>
                </div>

                {savingStatus && (
                  <p className="mt-3 text-xs text-[#777777]">Menyimpan status...</p>
                )}
              </div>
            </div>
          )}

          {(canCreateReport ||
            (editingId !== null &&
              reports.some(
                (report) => report.id === editingId && canManageReport(report),
              ))) && (
            <div className="mt-6">
              <form onSubmit={handleSubmit}>
                <label
                  htmlFor="report-content"
                  className="mb-2 block text-sm font-medium text-[#1f1e30]"
                >
                  Isi Laporan
                </label>

                <textarea
                  id="report-content"
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  placeholder="Jelaskan pekerjaan yang sudah diselesaikan pada tugas ini..."
                  rows={6}
                  required
                  className="min-h-[120px] w-full resize-y rounded-xl border border-[#EEEEEE] bg-white px-4 py-3 text-sm leading-6 text-[#1f1e30] outline-none transition-colors placeholder:text-[#999999] focus:border-[#1f1e30]"
                />

                <div className="mt-4 rounded-xl border border-[#EEEEEE] p-4">
                  <label
                    htmlFor="report-image"
                    className="block text-sm font-medium text-[#1f1e30]"
                  >
                    Gambar Bukti (opsional)
                  </label>
                  <p className="mt-1 text-xs text-[#777777]">
                    PNG, JPG, JPEG, atau WebP. Maksimal 5 MB.
                  </p>
                  <input
                    id="report-image"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={saving}
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      if (file && file.size > 5 * 1024 * 1024) {
                        setErrorMessage("Ukuran gambar maksimal 5 MB.");
                        event.target.value = "";
                        return;
                      }
                      setErrorMessage("");
                      setSelectedImage(file);
                      setImagePreview(file ? URL.createObjectURL(file) : null);
                      setRemoveExistingImage(false);
                    }}
                    className="hidden"
                  />
                  <label
                    htmlFor="report-image"
                    className="mt-3 inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-[#B7FE1A] px-3 text-xs font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12]"
                  >
                    Pilih File
                  </label>
                  {(imagePreview ||
                    (existingImageUrl && !removeExistingImage)) && (
                    <div className="mt-3">
                      <img
                        src={imagePreview || existingImageUrl || undefined}
                        alt="Preview gambar laporan"
                        className="max-h-72 max-w-full rounded-lg border border-[#EEEEEE] object-contain"
                      />
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          if (imagePreview) URL.revokeObjectURL(imagePreview);
                          setSelectedImage(null);
                          setImagePreview(null);
                          setRemoveExistingImage(true);
                        }}
                        className="mt-2 text-sm font-medium text-red-600"
                      >
                        Hapus gambar
                      </button>
                    </div>
                  )}
                  {existingImagePath && removeExistingImage && (
                    <p className="mt-2 text-xs text-[#777777]">
                      Gambar lama akan dihapus saat perubahan laporan disimpan.
                    </p>
                  )}
                </div>

                <div className="mt-4 rounded-xl border border-[#EEEEEE] p-4">
                  <label
                    htmlFor="report-file"
                    className="block text-sm font-medium text-[#1f1e30]"
                  >
                    File Pendukung (opsional)
                  </label>
                  <p className="mt-1 text-xs leading-5 text-[#777777]">
                    PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, ZIP, atau file lainnya. Maksimal 10 MB.
                  </p>
                  <input
                    id="report-file"
                    type="file"
                    disabled={saving}
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt,.csv"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      if (file && file.size > 10 * 1024 * 1024) {
                        setErrorMessage("Ukuran file maksimal 10 MB.");
                        event.target.value = "";
                        return;
                      }
                      setErrorMessage("");
                      setSelectedFile(file);
                      setRemoveExistingFile(false);
                    }}
                    className="hidden"
                  />
                  <label
                    htmlFor="report-file"
                    className="mt-3 inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-[#B7FE1A] px-3 text-xs font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12]"
                  >
                    Pilih File
                  </label>

                  {selectedFile && (
                    <div className="mt-3 flex flex-col items-start gap-2 text-sm text-[#555563]">
                      <span className="break-all">{selectedFile.name}</span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          setSelectedFile(null);
                          const input = document.getElementById("report-file") as HTMLInputElement | null;
                          if (input) input.value = "";
                        }}
                        className="text-sm font-medium text-red-600"
                      >
                        Hapus pilihan
                      </button>
                    </div>
                  )}

                  {!selectedFile && existingFileName && !removeExistingFile && (
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                      <a
                        href={existingFileUrl || undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all font-medium text-[#65A30D] underline"
                      >
                        {existingFileName}
                      </a>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setRemoveExistingFile(true)}
                        className="text-xs font-medium text-red-600"
                      >
                        Hapus file
                      </button>
                    </div>
                  )}

                  {existingFilePath && removeExistingFile && (
                    <p className="mt-2 text-xs text-[#777777]">
                      File lama akan dihapus saat perubahan laporan disimpan.
                    </p>
                  )}
                </div>

                {isStaff && !editingId && task.status !== "Berjalan" && (
                  <p className="mt-4 text-xs leading-5 text-[#777777]">
                    Ubah status tugas menjadi Berjalan terlebih dahulu untuk mengirim laporan.
                  </p>
                )}

                <div className="mt-5 flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                  {!editingId && (
                    <button
                      type="button"
                      onClick={() => router.push("/dashboard/tasks")}
                      disabled={saving}
                      className={TEXT.secondaryButton}
                    >
                      Batal
                    </button>
                  )}

                  {editingId && (
                    <button
                      type="button"
                      onClick={cancelEdit}
                      disabled={saving}
                      className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-[#1f1e30] px-4 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
                    >
                      Batal
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={
                      saving ||
                      !content.trim() ||
                      (!editingId && isStaff && task.status !== "Berjalan") ||
                      (editingId !== null && !hasEditChanges)
                    }
                    className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#B7FE1A] px-5 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
                  >
                    {saving
                      ? "Menyimpan..."
                      : editingId
                        ? "Simpan"
                        : isStaff
                          ? "Kirim"
                          : "Kirim"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </section>

        {/* RIWAYAT LAPORAN */}
        <section className="overflow-hidden rounded-2xl border border-[#EEEEEE] bg-white shadow-[0_2px_10px_rgba(31,30,48,0.04)]">
          <div className="flex items-center justify-between gap-3 border-b border-[#EEEEEE] px-5 py-5 sm:px-8">
            <h2 className="text-lg font-semibold text-[#1f1e30]">
              Laporan Tugas
            </h2>

            {editableReport && (
              <button
                type="button"
                onClick={() => handleEdit(editableReport)}
                className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#65A30D] bg-[#f1ffcc] px-3 py-1.5 text-sm font-normal text-[#65A30D] transition-colors hover:bg-[#e7f7b8]"
              >
                Edit
              </button>
            )}
          </div>

          {reports.length > 0 ? (
            <div className="divide-y divide-[#EEEEEE]">
              {reports.map((report) => (
                <article key={report.id} className="px-5 py-6 sm:px-8">
                  <p className="mt-3 line-clamp-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#555563]">
                    {report.content}
                  </p>

                  <p className="mt-2 text-xs text-[#888888]">
                    {new Date(report.updated_at).getTime() >
                    new Date(report.created_at).getTime()
                      ? `Diperbarui: ${formatDate(report.updated_at)}`
                      : `Dibuat: ${formatDate(report.created_at)}`}
                  </p>

                  {report.image_url && (
                    <div className="mt-4">
                      <a
                        href={report.image_url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <img
                          src={report.image_url}
                          alt="Gambar pendukung laporan tugas"
                          className="block max-h-24 max-w-[160px] rounded-lg border border-[#EEEEEE] object-contain"
                        />
                      </a>
                    </div>
                  )}

                  {report.file_url && report.file_name && (
                    <div className="mt-3">
                      <a
                        href={report.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Buka file ${report.file_name}`}
                        className="flex w-full items-center gap-3 rounded-xl border border-[#EEEEEE] bg-white px-3 py-3"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#f1ffcc] text-[#1f1e30]">
                          <span
                            className="material-symbols-outlined text-[22px]"
                            aria-hidden="true"
                          >
                            description
                          </span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block break-all text-sm font-medium leading-5 text-[#333333]">
                            {report.file_name}
                          </span>
                          <span className="mt-1 block text-xs text-[#888888]">
                            Klik untuk melihat atau mengunduh file
                          </span>
                        </span>
                        <span
                          className="material-symbols-outlined mr-2 shrink-0 text-[20px] text-[#1f1e30]"
                          aria-hidden="true"
                        >
                          download
                        </span>
                      </a>
                    </div>
                  )}

                  <div className="mt-5 rounded-xl border border-[#EEEEEE] bg-white p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-[#1f1e30]">
                          Peninjauan
                        </h3>
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium text-[#1f1e30] ${(reviews[report.id]?.review_status ?? "Belum Ditinjau") === "Disetujui" ? "bg-[#E8F5C8]" : (reviews[report.id]?.review_status ?? "Belum Ditinjau") === "Perlu Perbaikan" ? "bg-[#fce2d3]" : "bg-[#feefd2]"}`}
                        >
                          {reviews[report.id]?.review_status ??
                            "Belum Ditinjau"}
                        </span>
                      </div>
                      {(isAdmin || isProjectManager) &&
                        editingReviewId !== report.id && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewDrafts((prev) => ({
                                ...prev,
                                [report.id]: {
                                  status:
                                    reviews[report.id]?.review_status ===
                                      "Disetujui" ||
                                    reviews[report.id]?.review_status ===
                                      "Perlu Perbaikan"
                                      ? reviews[report.id].review_status
                                      : "",
                                  feedback: reviews[report.id]?.feedback ?? "",
                                },
                              }));
                              setEditingReviewId(report.id);
                            }}
                            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#65A30D] bg-[#f1ffcc] px-3 py-1.5 text-sm font-normal text-[#65A30D] transition-colors hover:bg-[#e7f7b8]"
                          >
                            Tinjau
                          </button>
                        )}
                    </div>
                    {isAdmin || isProjectManager ? (
                      editingReviewId === report.id ? (
                        <div className="mt-4 space-y-4">
                          <div>
                            <label className="mb-2 block text-sm font-medium text-[#1f1e30]">
                              Status peninjauan
                            </label>
                            <div className="relative">
                              <select
                                value={reviewDrafts[report.id]?.status ?? ""}
                                onChange={(e) =>
                                  setReviewDrafts((prev) => ({
                                    ...prev,
                                    [report.id]: {
                                      status: e.target.value,
                                      feedback: prev[report.id]?.feedback ?? "",
                                    },
                                  }))
                                }
                                className="h-[54px] w-full appearance-none rounded-xl border border-[#EEEEEE] bg-white px-4 pr-10 text-sm font-normal text-[#1f1e30] outline-none transition-colors focus:border-[#1f1e30]"
                              >
                                <option value="" disabled hidden>
                                  Pilih status peninjauan
                                </option>
                                <option value="Perlu Perbaikan">
                                  Perlu Perbaikan
                                </option>
                                <option value="Disetujui">Disetujui</option>
                              </select>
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
                            </div>
                          </div>
                          <div>
                            <label className="mb-2 block text-sm font-medium text-[#1f1e30]">
                              Catatan Peninjauan
                            </label>
                            <textarea
                              value={reviewDrafts[report.id]?.feedback ?? ""}
                              onChange={(e) =>
                                setReviewDrafts((prev) => ({
                                  ...prev,
                                  [report.id]: {
                                    status:
                                      prev[report.id]?.status ??
                                      reviews[report.id]?.review_status ??
                                      "Belum Ditinjau",
                                    feedback: e.target.value,
                                  },
                                }))
                              }
                              rows={3}
                              placeholder="Isi catatan peninjauan atau arahan perbaikan..."
                              className="w-full resize-y rounded-xl border border-[#EEEEEE] bg-white px-4 py-3 text-sm leading-6 text-[#1f1e30] outline-none transition-colors placeholder:text-[#999999] focus:border-[#1f1e30]"
                            />
                          </div>
                          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setReviewDrafts((prev) => ({
                                  ...prev,
                                  [report.id]: {
                                    status:
                                      reviews[report.id]?.review_status ??
                                      "Belum Ditinjau",
                                    feedback:
                                      reviews[report.id]?.feedback ?? "",
                                  },
                                }));
                                setEditingReviewId(null);
                              }}
                              disabled={savingReviewId === report.id}
                              className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-[#1f1e30] px-4 text-sm font-normal text-white transition-colors hover:bg-[#333247] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewSave(report)}
                              disabled={savingReviewId === report.id}
                              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-4 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
                            >
                              {savingReviewId === report.id
                                ? "Menyimpan..."
                                : "Simpan"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3">
                          <div className="rounded-lg border border-[#eeeeee] bg-white px-3 py-3">
                            <p className="text-xs font-medium text-[#777777]">
                              Peninjauan
                            </p>

                            <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-[#333333]">
                              {reviews[report.id]?.feedback ||
                                "Belum ada peninjauan."}
                            </p>
                          </div>

                          {reviews[report.id]?.updated_at && (
                            <p className="mt-2 text-xs text-[#888888]">
                              Diperbarui:{" "}
                              {formatDate(reviews[report.id].updated_at)}
                            </p>
                          )}
                        </div>
                      )
                    ) : (
                      <div className="mt-3">
                        <div className="rounded-lg border border-[#eeeeee] bg-white px-3 py-3">
                          <p className="text-xs font-medium text-[#777777]">
                            Peninjauan
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#333333]">
                            {reviews[report.id]?.feedback ||
                              "Belum ada peninjauan."}
                          </p>
                        </div>
                        {reviews[report.id]?.updated_at && (
                          <p className="mt-2 text-xs text-[#888888]">
                            Diperbarui:{" "}
                            {formatDate(reviews[report.id].updated_at)}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {(isAdmin || isProjectManager) &&
                    reviews[report.id]?.review_status === "Disetujui" && (
                      <div className="mt-4 rounded-xl border border-[#EEEEEE] p-4">
                        <label className="flex cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            checked={report.client_visible}
                            onChange={() => handleVisibilityToggle(report)}
                            disabled={savingVisibilityId === report.id}
                            className="mt-1 h-4 w-4 rounded border-[#D1D5DB] accent-[#B7FE1A] disabled:cursor-not-allowed"
                          />

                          <span className="flex flex-col gap-1">
                            <span className="text-sm font-medium text-[#1f1e30]">
                              Tampilkan laporan kepada klien
                            </span>

                            <span className="text-xs leading-5 text-[#777777]">
                              Jika dinonaktifkan, laporan tidak ditampilkan pada
                              halaman publik proyek.
                            </span>

                            {savingVisibilityId === report.id && (
                              <span className="text-xs text-[#777777]">
                                Menyimpan...
                              </span>
                            )}
                          </span>
                        </label>
                      </div>
                    )}
                </article>
              ))}
            </div>
          ) : (
            <div className="flex min-h-[200px] flex-col items-center justify-center px-5 py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#f1ffcc] text-[#1f1e30]">
                <span
                  className="material-symbols-outlined text-[24px] leading-none"
                  aria-hidden="true"
                >
                  description
                </span>
              </div>

              <h3 className="mt-4 text-sm font-semibold text-[#1f1e30]">
                Belum Ada Laporan
              </h3>

              <p className="mt-1 max-w-sm text-sm text-[#777777]">
                Belum ada laporan pengerjaan untuk tugas ini.
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatDate(date: string) {
  return dateFormatter.format(new Date(date));
}
