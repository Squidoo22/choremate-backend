const { PrismaClient } = require("@prisma/client");

// Singleton, щоб не плодити з'єднання при hot-reload у dev-режимі
const prisma = global.__prisma || new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  global.__prisma = prisma;
}

module.exports = prisma;
