const prisma = require("../config/db");

// GET /api/households/:householdId/statistics
async function getStatistics(req, res, next) {
  try {
    const { householdId } = req.params;

    const household = await prisma.household.findUnique({
      where: { id: householdId },
      include: { members: { include: { user: true } } },
    });

    if (!household) {
      return res.status(404).json({ error: "Простір не знайдено" });
    }

    const tasks = await prisma.task.findMany({ where: { householdId } });

    const totalDone = tasks.filter((t) => t.status === "DONE").length;
    const totalOverdue = tasks.filter((t) => t.status === "OVERDUE").length;

    const perMember = household.members.map((member) => {
      const memberTasks = tasks.filter((t) => t.assigneeId === member.userId);
      const doneTasks = memberTasks.filter((t) => t.status === "DONE");

      const completionTimes = doneTasks
        .filter((t) => t.completedAt)
        .map((t) => (new Date(t.completedAt) - new Date(t.createdAt)) / 1000 / 60 / 60); // у годинах

      const avgCompletionHours =
        completionTimes.length > 0
          ? completionTimes.reduce((a, b) => a + b, 0) / completionTimes.length
          : null;

      return {
        userId: member.userId,
        name: member.user.name,
        doneCount: doneTasks.length,
        overdueCount: memberTasks.filter((t) => t.status === "OVERDUE").length,
        sharePercent: totalDone > 0 ? Math.round((doneTasks.length / totalDone) * 100) : 0,
        avgCompletionHours,
      };
    });

    const mostActive = perMember.reduce(
      (top, m) => (!top || m.doneCount > top.doneCount ? m : top),
      null
    );

    res.json({
      totalDone,
      totalOverdue,
      perMember,
      mostActive: mostActive ? mostActive.name : null,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getStatistics };
