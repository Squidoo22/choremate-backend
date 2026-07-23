const prisma = require("../config/db");

// POST /api/attention-relay
// Зберігає обраний (або кастомний) компенсаційний жест за прострочену задачу
async function createAttentionRelay(req, res, next) {
  try {
    const { taskId, toUserId, gestureType, customText } = req.body;
    const fromUserId = req.userId;

    if (!taskId || !toUserId || !gestureType) {
      return res.status(400).json({ error: "taskId, toUserId, gestureType є обов'язковими" });
    }

    const task = await prisma.task.findUnique({ where: { id: taskId } });
    if (!task) {
      return res.status(404).json({ error: "Задачу не знайдено" });
    }

    const relay = await prisma.attentionRelay.create({
      data: {
        taskId,
        fromUserId,
        toUserId,
        gestureType,
        customText: customText || null,
      },
    });

    res.status(201).json(relay);
  } catch (err) {
    next(err);
  }
}

module.exports = { createAttentionRelay };
