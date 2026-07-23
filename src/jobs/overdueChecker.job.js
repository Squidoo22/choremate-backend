const cron = require("node-cron");
const prisma = require("../config/db");

// Перевіряє прострочені задачі кожні 15 хвилин
function startOverdueChecker() {
  cron.schedule("*/15 * * * *", async () => {
    try {
      const now = new Date();

      const result = await prisma.task.updateMany({
        where: {
          status: "PENDING",
          dueDate: { lt: now },
        },
        data: { status: "OVERDUE" },
      });

      if (result.count > 0) {
        console.log(`[overdueChecker] Переведено в OVERDUE: ${result.count} задач(і)`);
      }
    } catch (err) {
      console.error("[overdueChecker] Помилка:", err);
    }
  });

  console.log("[overdueChecker] Крон-джоба запущена (кожні 15 хв)");
}

module.exports = { startOverdueChecker };
