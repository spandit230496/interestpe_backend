// scripts/cleanup_test_data.js
// Remove the integration-test user (9999999999) and every related row so the
// shared production DB is not polluted with test data.
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
process.env.DB_HOST = "127.0.0.1";

const sequelize = require("../src/config/db");

(async () => {
  try {
    await sequelize.authenticate();
    const PHONE = "9999999999";

    const [users] = await sequelize.query(`SELECT "userId" FROM "Users" WHERE "phoneNumber" = :p`, { replacements: { p: PHONE } });
    if (!users.length) {
      console.log("No test user found — nothing to clean.");
      await sequelize.close();
      process.exit(0);
    }
    const userId = users[0].userId;
    console.log("Cleaning test user:", userId);

    // Delete child rows first (FK-safe order).
    await sequelize.query(`DELETE FROM "interest_records" WHERE "userId" = :u`, { replacements: { u: userId } });
    await sequelize.query(`DELETE FROM "transactions" WHERE "userId" = :u`, { replacements: { u: userId } });
    await sequelize.query(`DELETE FROM "loans" WHERE "userId" = :u`, { replacements: { u: userId } });
    await sequelize.query(`DELETE FROM "Customers" WHERE "userId" = :u`, { replacements: { u: userId } });
    await sequelize.query(`DELETE FROM "notifications" WHERE "userId" = :u`, { replacements: { u: userId } });
    await sequelize.query(`DELETE FROM "app_settings" WHERE "userId" = :u`, { replacements: { u: userId } });
    await sequelize.query(`DELETE FROM "Khata" WHERE "userId" = :u`, { replacements: { u: userId } });
    await sequelize.query(`DELETE FROM "UserSecurities" WHERE "userId" = :u`, { replacements: { u: userId } });
    await sequelize.query(`DELETE FROM "Users" WHERE "userId" = :u`, { replacements: { u: userId } });

    // Verify.
    const [check] = await sequelize.query(`SELECT COUNT(*)::int AS c FROM "Users" WHERE "phoneNumber" = :p`, { replacements: { p: PHONE } });
    console.log("Remaining test users:", check[0].c);

    await sequelize.close();
  } catch (err) {
    console.error("Cleanup failed:", err.message);
    await sequelize.close();
    process.exit(1);
  }
})();
