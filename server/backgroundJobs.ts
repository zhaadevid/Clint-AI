import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type BackgroundJobMode = "chat" | "task";
export type BackgroundJobStatus = "running" | "completed" | "error" | "cancelled";

export interface StoredBackgroundEvent {
  seq: number;
  payload: Record<string, unknown>;
}

export interface BackgroundJobSnapshot {
  jobId: string;
  conversationId: string;
  taskId?: string;
  assistantMsgId: string;
  ownerUid: string;
  mode: BackgroundJobMode;
  status: BackgroundJobStatus;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  lastSeq: number;
  events: StoredBackgroundEvent[];
}

export type JobSubscriber = (seq: number, payload: Record<string, unknown>) => void;

export interface BackgroundJobHandle {
  jobId: string;
  conversationId: string;
  taskId?: string;
  assistantMsgId: string;
  ownerUid: string;
  mode: BackgroundJobMode;
  abortController: AbortController;
  isCancelled: () => boolean;
  emit: (payload: Record<string, unknown>) => number;
  complete: (pausedForUserInput?: boolean) => void;
  fail: (errorMessage: string) => void;
  cancel: () => boolean;
  subscribe: (listener: JobSubscriber) => () => void;
  getSnapshot: () => BackgroundJobSnapshot;
}

const JOBS_DIR = path.resolve(process.cwd(), "data", "background-jobs");
const MAX_JOB_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_STORED_EVENTS = 250;
const PERSIST_THROTTLE_MS = 1200;

interface InternalJobRecord {
  jobId: string;
  conversationId: string;
  taskId?: string;
  assistantMsgId: string;
  ownerUid: string;
  mode: BackgroundJobMode;
  status: BackgroundJobStatus;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  lastSeq: number;
  events: StoredBackgroundEvent[];
  subscribers: Set<JobSubscriber>;
  abortController: AbortController;
  persistTimer: ReturnType<typeof setTimeout> | null;
  lastPersistedAt: number;
}

const jobsMap = new Map<string, InternalJobRecord>();
let initialized = false;

function sanitizeJobId(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 80);
}

function getJobFilePath(jobId: string): string {
  return path.join(JOBS_DIR, `${sanitizeJobId(jobId)}.json`);
}

function ensureJobsDir(): void {
  try {
    fs.mkdirSync(JOBS_DIR, { recursive: true });
  } catch {
    // ignore mkdir race
  }
}

function writeJobToDisk(record: InternalJobRecord): void {
  ensureJobsDir();
  const safeId = sanitizeJobId(record.jobId);
  if (!safeId) return;
  const snapshot: BackgroundJobSnapshot = {
    jobId: record.jobId,
    conversationId: record.conversationId,
    ...(record.taskId ? { taskId: record.taskId } : {}),
    assistantMsgId: record.assistantMsgId,
    ownerUid: record.ownerUid,
    mode: record.mode,
    status: record.status,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    ...(record.completedAt ? { completedAt: record.completedAt } : {}),
    lastSeq: record.lastSeq,
    events: record.events,
  };
  const filePath = getJobFilePath(safeId);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(snapshot), "utf-8");
    fs.renameSync(tmpPath, filePath);
    record.lastPersistedAt = Date.now();
  } catch {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
  }
}

function schedulePersist(record: InternalJobRecord, immediate = false): void {
  if (immediate) {
    if (record.persistTimer) {
      clearTimeout(record.persistTimer);
      record.persistTimer = null;
    }
    writeJobToDisk(record);
    return;
  }
  const now = Date.now();
  if (now - record.lastPersistedAt >= PERSIST_THROTTLE_MS) {
    if (record.persistTimer) {
      clearTimeout(record.persistTimer);
      record.persistTimer = null;
    }
    writeJobToDisk(record);
    return;
  }
  if (!record.persistTimer) {
    record.persistTimer = setTimeout(() => {
      record.persistTimer = null;
      writeJobToDisk(record);
    }, PERSIST_THROTTLE_MS);
    record.persistTimer.unref?.();
  }
}

function loadPersistedJobsOnce(): void {
  if (initialized) return;
  initialized = true;
  ensureJobsDir();
  let entries: string[] = [];
  try {
    entries = fs.readdirSync(JOBS_DIR);
  } catch {
    return;
  }
  const now = Date.now();
  for (const entry of entries) {
    if (!entry.endsWith(".json")) continue;
    const fullPath = path.join(JOBS_DIR, entry);
    try {
      const raw = fs.readFileSync(fullPath, "utf-8");
      const parsed = JSON.parse(raw) as Partial<BackgroundJobSnapshot>;
      if (!parsed || typeof parsed.jobId !== "string" || !parsed.conversationId) {
        continue;
      }
      const updatedAt = typeof parsed.updatedAt === "number" ? parsed.updatedAt : now;
      if (now - updatedAt > MAX_JOB_AGE_MS) {
        try {
          fs.unlinkSync(fullPath);
        } catch {
          // ignore
        }
        continue;
      }
      const events = Array.isArray(parsed.events)
        ? (parsed.events as StoredBackgroundEvent[])
        : [];
      let status: BackgroundJobStatus =
        parsed.status === "completed" ||
        parsed.status === "error" ||
        parsed.status === "cancelled" ||
        parsed.status === "running"
          ? parsed.status
          : "error";
      let lastSeq = typeof parsed.lastSeq === "number" ? parsed.lastSeq : events.length;

      // Any job still marked "running" from a previous server process was interrupted by restart
      if (status === "running") {
        status = "error";
        lastSeq += 1;
        events.push({
          seq: lastSeq,
          payload: {
            type: "error",
            error:
              "Server dimulai ulang sebelum tugas selesai. Perubahan file yang sudah tersimpan tetap aman — klik Lanjutkan untuk meneruskan.",
          },
        });
      }

      const record: InternalJobRecord = {
        jobId: parsed.jobId,
        conversationId: parsed.conversationId,
        taskId: typeof parsed.taskId === "string" ? parsed.taskId : undefined,
        assistantMsgId:
          typeof parsed.assistantMsgId === "string" ? parsed.assistantMsgId : "",
        ownerUid: typeof parsed.ownerUid === "string" ? parsed.ownerUid : "",
        mode: parsed.mode === "task" ? "task" : "chat",
        status,
        createdAt: typeof parsed.createdAt === "number" ? parsed.createdAt : updatedAt,
        updatedAt,
        completedAt:
          typeof parsed.completedAt === "number"
            ? parsed.completedAt
            : status === "error"
              ? now
              : undefined,
        lastSeq,
        events,
        subscribers: new Set(),
        abortController: new AbortController(),
        persistTimer: null,
        lastPersistedAt: now,
      };
      jobsMap.set(record.jobId, record);
      if (parsed.status === "running") {
        writeJobToDisk(record);
      }
    } catch {
      // ignore corrupted job file
    }
  }
}

function pruneExpiredJobs(): void {
  const now = Date.now();
  for (const [id, rec] of jobsMap.entries()) {
    if (rec.status !== "running" && now - rec.updatedAt > MAX_JOB_AGE_MS) {
      jobsMap.delete(id);
      try {
        fs.unlinkSync(getJobFilePath(id));
      } catch {
        // ignore
      }
    }
  }
}

function coalesceStoredEvent(
  events: StoredBackgroundEvent[],
  seq: number,
  payload: Record<string, unknown>
): void {
  const type = payload.type;
  const last = events[events.length - 1];

  if (
    type === "text" &&
    typeof payload.text === "string" &&
    last &&
    last.payload.type === "text" &&
    typeof last.payload.text === "string"
  ) {
    last.seq = seq;
    last.payload.text += payload.text;
    return;
  }

  if (
    type === "thought" &&
    typeof payload.text === "string" &&
    last &&
    last.payload.type === "thought" &&
    typeof last.payload.text === "string"
  ) {
    last.seq = seq;
    last.payload.text += payload.text;
    return;
  }

  if (
    type === "activity" &&
    payload.activity &&
    typeof payload.activity === "object" &&
    typeof (payload.activity as Record<string, unknown>).id === "string"
  ) {
    const actId = (payload.activity as Record<string, unknown>).id;
    const existingIdx = events.findIndex(
      (e) =>
        e.payload.type === "activity" &&
        e.payload.activity &&
        typeof e.payload.activity === "object" &&
        (e.payload.activity as Record<string, unknown>).id === actId
    );
    if (existingIdx >= 0) {
      events[existingIdx] = { seq, payload: structuredCloneSafe(payload) };
      return;
    }
  }

  if (type === "task_event" && payload.event === "workspace_files") {
    const existingIdx = events.findIndex(
      (e) => e.payload.type === "task_event" && e.payload.event === "workspace_files"
    );
    if (existingIdx >= 0) {
      events[existingIdx] = { seq, payload: structuredCloneSafe(payload) };
      return;
    }
  }

  events.push({ seq, payload: structuredCloneSafe(payload) });

  if (events.length > MAX_STORED_EVENTS) {
    // Drop oldest non-terminal activity/plan_step entries if buffer ever gets huge
    const dropIdx = events.findIndex(
      (e) =>
        e.payload.type !== "meta" &&
        e.payload.type !== "text" &&
        e.payload.type !== "done" &&
        e.payload.type !== "error" &&
        !(e.payload.type === "task_event" &&
          (e.payload.event === "init" ||
            e.payload.event === "workspace_files" ||
            e.payload.event === "final_report"))
    );
    if (dropIdx >= 0) {
      events.splice(dropIdx, 1);
    } else {
      events.shift();
    }
  }
}

function structuredCloneSafe(obj: Record<string, unknown>): Record<string, unknown> {
  try {
    return JSON.parse(JSON.stringify(obj)) as Record<string, unknown>;
  } catch {
    return { ...obj };
  }
}

export function createBackgroundJob(params: {
  conversationId: string;
  taskId?: string;
  assistantMsgId: string;
  ownerUid: string;
  mode: BackgroundJobMode;
}): BackgroundJobHandle {
  loadPersistedJobsOnce();
  pruneExpiredJobs();

  const jobId = `job_${Date.now().toString(36)}_${crypto.randomBytes(6).toString("hex")}`;
  const now = Date.now();
  const record: InternalJobRecord = {
    jobId,
    conversationId: params.conversationId,
    taskId: params.taskId,
    assistantMsgId: params.assistantMsgId,
    ownerUid: params.ownerUid,
    mode: params.mode,
    status: "running",
    createdAt: now,
    updatedAt: now,
    lastSeq: 0,
    events: [],
    subscribers: new Set(),
    abortController: new AbortController(),
    persistTimer: null,
    lastPersistedAt: 0,
  };
  jobsMap.set(jobId, record);
  schedulePersist(record, true);

  const emit = (payload: Record<string, unknown>): number => {
    record.lastSeq += 1;
    const seq = record.lastSeq;
    record.updatedAt = Date.now();

    if (payload.type === "done" && record.status === "running") {
      record.status = "completed";
      record.completedAt = record.updatedAt;
    } else if (payload.type === "error" && record.status === "running") {
      record.status = "error";
      record.completedAt = record.updatedAt;
    }

    coalesceStoredEvent(record.events, seq, payload);

    const immediatePersist =
      payload.type === "done" ||
      payload.type === "error" ||
      payload.type === "task_event" ||
      payload.type === "meta";
    schedulePersist(record, immediatePersist);

    for (const listener of Array.from(record.subscribers)) {
      try {
        listener(seq, payload);
      } catch {
        // Ignore broken subscriber callback
      }
    }
    return seq;
  };

  return {
    jobId,
    conversationId: record.conversationId,
    taskId: record.taskId,
    assistantMsgId: record.assistantMsgId,
    ownerUid: record.ownerUid,
    mode: record.mode,
    abortController: record.abortController,
    isCancelled: () => record.status === "cancelled" || record.abortController.signal.aborted,
    emit,
    complete: (pausedForUserInput = false) => {
      if (record.status === "running") {
        emit({ type: "done", pausedForUserInput });
      }
    },
    fail: (errorMessage: string) => {
      if (record.status === "running") {
        emit({ type: "error", error: errorMessage });
      }
    },
    cancel: () => {
      if (record.status !== "running") return false;
      record.status = "cancelled";
      record.completedAt = Date.now();
      record.abortController.abort(new Error("JOB_CANCELLED"));
      emit({ type: "error", error: "Dihentikan oleh pengguna.", cancelled: true });
      return true;
    },
    subscribe: (listener: JobSubscriber) => {
      record.subscribers.add(listener);
      return () => {
        record.subscribers.delete(listener);
      };
    },
    getSnapshot: () => ({
      jobId: record.jobId,
      conversationId: record.conversationId,
      ...(record.taskId ? { taskId: record.taskId } : {}),
      assistantMsgId: record.assistantMsgId,
      ownerUid: record.ownerUid,
      mode: record.mode,
      status: record.status,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      ...(record.completedAt ? { completedAt: record.completedAt } : {}),
      lastSeq: record.lastSeq,
      events: record.events,
    }),
  };
}

export function getBackgroundJob(jobId: string): {
  snapshot: BackgroundJobSnapshot;
  subscribe: (listener: JobSubscriber) => () => void;
  cancel: () => boolean;
} | null {
  loadPersistedJobsOnce();
  const cleanId = sanitizeJobId(jobId);
  if (!cleanId) return null;
  const record = jobsMap.get(cleanId);
  if (!record) return null;
  return {
    snapshot: {
      jobId: record.jobId,
      conversationId: record.conversationId,
      ...(record.taskId ? { taskId: record.taskId } : {}),
      assistantMsgId: record.assistantMsgId,
      ownerUid: record.ownerUid,
      mode: record.mode,
      status: record.status,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      ...(record.completedAt ? { completedAt: record.completedAt } : {}),
      lastSeq: record.lastSeq,
      events: record.events,
    },
    subscribe: (listener: JobSubscriber) => {
      record.subscribers.add(listener);
      return () => {
        record.subscribers.delete(listener);
      };
    },
    cancel: () => {
      if (record.status !== "running") return false;
      record.status = "cancelled";
      record.completedAt = Date.now();
      record.abortController.abort(new Error("JOB_CANCELLED"));
      record.lastSeq += 1;
      const seq = record.lastSeq;
      const payload: Record<string, unknown> = {
        type: "error",
        error: "Dihentikan oleh pengguna.",
        cancelled: true,
      };
      record.updatedAt = record.completedAt;
      coalesceStoredEvent(record.events, seq, payload);
      schedulePersist(record, true);
      for (const listener of Array.from(record.subscribers)) {
        try {
          listener(seq, payload);
        } catch {
          // ignore
        }
      }
      return true;
    },
  };
}

export function listBackgroundJobsForUser(params: {
  ownerUid: string;
  conversationIds?: string[];
  includeFinishedWithinMs?: number;
}): Array<Omit<BackgroundJobSnapshot, "events">> {
  loadPersistedJobsOnce();
  pruneExpiredJobs();
  const convFilter =
    params.conversationIds && params.conversationIds.length > 0
      ? new Set(params.conversationIds)
      : null;
  const maxFinishedAge = params.includeFinishedWithinMs ?? 12 * 60 * 60 * 1000;
  const now = Date.now();

  const out: Array<Omit<BackgroundJobSnapshot, "events">> = [];
  for (const record of jobsMap.values()) {
    if (record.ownerUid !== params.ownerUid) continue;
    if (convFilter && !convFilter.has(record.conversationId)) continue;
    if (record.status !== "running" && now - record.updatedAt > maxFinishedAge) {
      continue;
    }
    out.push({
      jobId: record.jobId,
      conversationId: record.conversationId,
      ...(record.taskId ? { taskId: record.taskId } : {}),
      assistantMsgId: record.assistantMsgId,
      ownerUid: record.ownerUid,
      mode: record.mode,
      status: record.status,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      ...(record.completedAt ? { completedAt: record.completedAt } : {}),
      lastSeq: record.lastSeq,
    });
  }
  out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out;
}
