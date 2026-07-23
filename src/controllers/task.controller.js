const prisma = require("../config/db");

const POINTS_PER_TASK = 10;

function getNextDueDate(currentDueDate, recurrence) {
  const next = new Date(currentDueDate);

  switch (recurrence) {
    case "DAILY":
      next.setDate(next.getDate() + 1);
      break;
    case "WEEKLY":
      next.setDate(next.getDate() + 7);
      break;
    case "MONTHLY":
      next.setMonth(next.getMonth() + 1);
      break;
    default:
      return null;
  }

  return next;
}

function isYesterday(date) {
  if (!date) return false;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return (
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate()
  );
}

// POST /api/tasks
async function createTask(req, res, next) {
  try {
    const { title, category, dueDate, recurrence, assigneeId, householdId } = req.body;

    if (!title || !category || !dueDate || !householdId) {
      return res.status(400).json({ error: "title, category, dueDate, householdId є обов'язковими" });
    }

    const task = await prisma.task.create({
      data: {
        title,
        category,
        dueDate: new Date(dueDate),
        recurrence: recurrence || "NONE",
        assigneeId: assigneeId || null,
        householdId,
      },
    });

    res.status(201).json(task);
  } catch (err) {
    next(err);
  }
}

// GET /api/households/:householdId/tasks
async function listTasks(req, res, next) {
  try {
    const { householdId } = req.params;

    const tasks = await prisma.task.findMany({
      where: { householdId },
      include: { assignee: true },
      orderBy: { dueDate: "asc" },
    });

    res.json(tasks);
  } catch (err) {
    next(err);
  }
}

// PATCH /api/tasks/:id/complete
async function completeTask(req, res, next) {
  try {
    const { id } = req.params;
    const userId = req.userId;

    const task = await prisma.task.findUnique({ where: { id } });
    if (!task) {
      return res.status(404).json({ error: "Задачу не знайдено" });
    }

    const completedAt = new Date();

    const updatedTask = await prisma.task.update({
      where: { id },
      data: { status: "DONE", completedAt },
    });

    // Гейміфікація: бали + стрік (тільки якщо виконано вчасно)
    if (completedAt <= task.dueDate) {
      const user = await prisma.user.findUnique({ where: { id: userId } });

      const streakContinues = isYesterday(user.lastCompletedAt);
      const newStreak = streakContinues ? user.streakCount + 1 : 1;

      await prisma.user.update({
        where: { id: userId },
        data: {
          points: { increment: POINTS_PER_TASK },
          streakCount: newStreak,
          lastCompletedAt: completedAt,
        },
      });
    }

    // Регулярність: створюємо наступний інстанс задачі
    const nextDueDate = getNextDueDate(task.dueDate, task.recurrence);
    let nextTask = null;

    if (nextDueDate) {
      nextTask = await prisma.task.create({
        data: {
          title: task.title,
          category: task.category,
          dueDate: nextDueDate,
          recurrence: task.recurrence,
          assigneeId: task.assigneeId,
          householdId: task.householdId,
        },
      });
    }

    res.json({ task: updatedTask, nextTask });
  } catch (err) {
    next(err);
  }
}

module.exports = { createTask, listTasks, completeTask };
