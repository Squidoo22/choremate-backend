const { customAlphabet } = require("nanoid");

// Без символів, що легко переплутати (0/O, 1/I)
const nanoid = customAlphabet("ABCDEFGHJKMNPQRSTUVWXYZ23456789", 6);

function generateInviteCode() {
  return nanoid();
}

module.exports = { generateInviteCode };
