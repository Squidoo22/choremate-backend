require("dotenv").config();

const app = require("./app");
const { startOverdueChecker } = require("./jobs/overdueChecker.job");

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
  console.log(`ChoreMate API запущено на порту ${PORT}`);
  startOverdueChecker();
});
