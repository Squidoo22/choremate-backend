const prisma = require("../config/db");
const { generateInviteCode } = require("../utils/inviteCode");

// POST /api/households
async function createHousehold(req, res, next) {
  try {
    const { name } = req.body;
    const userId = req.userId;

    if (!name) {
      return res.status(400).json({ error: "Назва простору є обов'язковою" });
    }

    const inviteCode = generateInviteCode();

    const household = await prisma.household.create({
      data: {
        name,
        inviteCode,
        members: {
          create: { userId, role: "ADMIN" },
        },
      },
      include: { members: true },
    });

    res.status(201).json({
      household,
      inviteLink: `${process.env.CLIENT_URL}/join/${inviteCode}`,
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/households/join
async function joinHousehold(req, res, next) {
  try {
    const { inviteCode } = req.body;
    const userId = req.userId;

    if (!inviteCode) {
      return res.status(400).json({ error: "inviteCode є обов'язковим" });
    }

    const household = await prisma.household.findUnique({ where: { inviteCode } });
    if (!household) {
      return res.status(404).json({ error: "Простір з таким кодом не знайдено" });
    }

    const existingMembership = await prisma.householdMember.findUnique({
      where: { userId_householdId: { userId, householdId: household.id } },
    });

    if (existingMembership) {
      return res.status(409).json({ error: "Ви вже є учасником цього простору" });
    }

    const membership = await prisma.householdMember.create({
      data: { userId, householdId: household.id, role: "MEMBER" },
    });

    res.status(201).json({ household, membership });
  } catch (err) {
    next(err);
  }
}

// GET /api/households/:id
async function getHousehold(req, res, next) {
  try {
    const { id } = req.params;

    const household = await prisma.household.findUnique({
      where: { id },
      include: { members: { include: { user: true } } },
    });

    if (!household) {
      return res.status(404).json({ error: "Простір не знайдено" });
    }

    res.json(household);
  } catch (err) {
    next(err);
  }
}

module.exports = { createHousehold, joinHousehold, getHousehold };
