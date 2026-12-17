const users = new Map<string, any>();
const projects = new Map<string, any>();
const tasks = new Map<string, any>();
const notes = new Map<string, any>();
const sessions = new Map<string, any>();

function now(): Date {
  return new Date();
}

export function resetDb() {
  users.clear();
  projects.clear();
  tasks.clear();
  notes.clear();
  sessions.clear();
}

function expandTask(task: any) {
  return {
    ...task,
    subtasks: [...task.subtasks]
      .sort((a, b) => a.position - b.position)
      .map((subtask) => ({ ...subtask })),
    project: task.projectId ? projects.get(task.projectId) ?? null : null,
  };
}

function expandSession(session: any) {
  const task = session.taskId ? tasks.get(session.taskId) : null;
  return {
    ...session,
    task: task ? { id: task.id, title: task.title } : null,
  };
}

export const fakePrisma: any = {
  user: {
    async upsert({ where, create, update }: any) {
      const existing = users.get(where.id);
      if (existing) {
        const next = { ...existing, ...update, updatedAt: now() };
        users.set(where.id, next);
        return next;
      }
      const created = {
        ...create,
        blocklist: create.blocklist ?? [],
        createdAt: now(),
        updatedAt: now(),
      };
      users.set(create.id, created);
      return created;
    },
    async update({ where, data }: any) {
      const existing = users.get(where.id);
      if (!existing) throw new Error("User not found");
      const next = { ...existing, ...data, updatedAt: now() };
      users.set(where.id, next);
      return next;
    },
  },

  project: {
    async findFirst({ where }: any) {
      for (const project of projects.values()) {
        if (where.id && project.id !== where.id) continue;
        if (where.userId && project.userId !== where.userId) continue;
        if (where.name) {
          const target = String(where.name.equals ?? "").toLowerCase();
          if (project.name.toLowerCase() !== target) continue;
        }
        return project;
      }
      return null;
    },
    async findMany({ where }: any) {
      return [...projects.values()]
        .filter((project) => !where?.userId || project.userId === where.userId)
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    async create({ data }: any) {
      const project = { id: crypto.randomUUID(), createdAt: now(), ...data };
      projects.set(project.id, project);
      return project;
    },
  },

  task: {
    async findMany({ where, include }: any) {
      let list = [...tasks.values()];
      if (where?.userId) list = list.filter((task) => task.userId === where.userId);
      if (where?.id?.in) {
        const ids = new Set(where.id.in);
        list = list.filter((task) => ids.has(task.id));
      }
      list.sort(
        (a, b) =>
          a.position - b.position || b.createdAt.getTime() - a.createdAt.getTime()
      );
      return list.map((task) => (include ? expandTask(task) : { ...task }));
    },
    async findFirst({ where }: any) {
      for (const task of tasks.values()) {
        if (where.id && task.id !== where.id) continue;
        if (where.userId && task.userId !== where.userId) continue;
        return task;
      }
      return null;
    },
    async aggregate({ where }: any) {
      const list = [...tasks.values()].filter(
        (task) => !where?.userId || task.userId === where.userId
      );
      const max = list.reduce(
        (value, task) => Math.max(value, task.position ?? 0),
        Number.NEGATIVE_INFINITY
      );
      return { _max: { position: Number.isFinite(max) ? max : null } };
    },
    async create({ data, include }: any) {
      const subtasks = (data.subtasks?.create ?? []).map((subtask: any) => ({
        id: crypto.randomUUID(),
        taskId: "",
        ...subtask,
      }));
      const task = {
        id: crypto.randomUUID(),
        userId: data.userId,
        projectId: data.projectId ?? null,
        title: data.title,
        notes: data.notes ?? null,
        priority: data.priority ?? "medium",
        tags: data.tags ?? [],
        dueDate: data.dueDate ?? null,
        completedAt: data.completedAt ?? null,
        position: data.position ?? 0,
        createdAt: now(),
        updatedAt: now(),
        subtasks,
      };
      for (const subtask of subtasks) subtask.taskId = task.id;
      tasks.set(task.id, task);
      return include ? expandTask(task) : { ...task };
    },
    async update({ where, data, include }: any) {
      const task = tasks.get(where.id);
      if (!task) throw new Error("Task not found");
      for (const [key, value] of Object.entries(data)) {
        if (key === "project" || key === "subtasks") continue;
        task[key] = value;
      }
      if (data.project) {
        if (data.project.connect) task.projectId = data.project.connect.id;
        if (data.project.disconnect) task.projectId = null;
      }
      if (data.subtasks) {
        const created = (data.subtasks.create ?? []).map((subtask: any) => ({
          id: crypto.randomUUID(),
          taskId: task.id,
          ...subtask,
        }));
        task.subtasks = created;
      }
      task.updatedAt = now();
      return include ? expandTask(task) : { ...task };
    },
    async updateMany({ where, data }: any) {
      let count = 0;
      for (const task of tasks.values()) {
        if (where.id && task.id !== where.id) continue;
        if (where.userId && task.userId !== where.userId) continue;
        Object.assign(task, data, { updatedAt: now() });
        count += 1;
      }
      return { count };
    },
    async deleteMany({ where }: any) {
      let count = 0;
      for (const [id, task] of tasks.entries()) {
        if (where.id && task.id !== where.id) continue;
        if (where.userId && task.userId !== where.userId) continue;
        tasks.delete(id);
        count += 1;
      }
      return { count };
    },
  },

  note: {
    async findMany({ where }: any) {
      let list = [...notes.values()].filter(
        (note) => !where?.userId || note.userId === where.userId
      );
      if (where?.OR) {
        list = list.filter((note) =>
          where.OR.some((clause: any) => {
            if (clause.title?.contains) {
              return note.title
                .toLowerCase()
                .includes(String(clause.title.contains).toLowerCase());
            }
            if (clause.content?.contains) {
              return note.content
                .toLowerCase()
                .includes(String(clause.content.contains).toLowerCase());
            }
            return false;
          })
        );
      }
      list.sort(
        (a, b) =>
          Number(b.pinned) - Number(a.pinned) ||
          b.updatedAt.getTime() - a.updatedAt.getTime()
      );
      return list.map((note) => ({ ...note }));
    },
    async findFirst({ where }: any) {
      for (const note of notes.values()) {
        if (where.id && note.id !== where.id) continue;
        if (where.userId && note.userId !== where.userId) continue;
        return { ...note };
      }
      return null;
    },
    async create({ data }: any) {
      const note = {
        id: crypto.randomUUID(),
        source: null,
        ...data,
        createdAt: now(),
        updatedAt: now(),
      };
      notes.set(note.id, note);
      return { ...note };
    },
    async update({ where, data }: any) {
      const note = notes.get(where.id);
      if (!note) throw new Error("Note not found");
      Object.assign(note, data, { updatedAt: now() });
      return { ...note };
    },
    async deleteMany({ where }: any) {
      let count = 0;
      for (const [id, note] of notes.entries()) {
        if (where.id && note.id !== where.id) continue;
        if (where.userId && note.userId !== where.userId) continue;
        notes.delete(id);
        count += 1;
      }
      return { count };
    },
  },

  focusSession: {
    async findMany({ where, take }: any) {
      const list = [...sessions.values()]
        .filter((session) => !where?.userId || session.userId === where.userId)
        .sort(
          (a, b) => b.completedAt.getTime() - a.completedAt.getTime()
        );
      return list.slice(0, take ?? list.length).map(expandSession);
    },
    async create({ data }: any) {
      const session = {
        id: crypto.randomUUID(),
        completedAt: now(),
        ...data,
      };
      sessions.set(session.id, session);
      return expandSession(session);
    },
  },

  async $transaction(items: Promise<unknown>[]) {
    return Promise.all(items);
  },
  async $disconnect() {},
};

export async function ensureUser(prisma: any, tokenUser: any) {
  const email = tokenUser.email ?? "";
  const name = tokenUser.name ?? null;
  return prisma.user.upsert({
    where: { id: tokenUser.sub },
    create: { id: tokenUser.sub, email, name },
    update: { ...(email ? { email } : {}), ...(name ? { name } : {}) },
  });
}
