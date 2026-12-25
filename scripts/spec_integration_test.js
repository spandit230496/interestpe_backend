// scripts/spec_integration_test.js
// End-to-end test of the spec-aligned endpoints against the test instance (5001).
// Uses node-fetch-style global fetch (Node 26 has global fetch).
const BASE = "http://127.0.0.1:5001";

let pass = 0;
let fail = 0;
let token = null;
let customerId = null;
let loanId = null;

function check(name, cond, extra) {
  if (cond) {
    pass++;
    console.log("  ✓", name);
  } else {
    fail++;
    console.log("  ✗ FAIL:", name, extra !== undefined ? JSON.stringify(extra) : "");
  }
}

async function req(method, path, body, auth) {
  const headers = { "Content-Type": "application/json" };
  if (auth) headers["Authorization"] = `Bearer ${auth}`;
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch (e) {}
  return { status: res.status, json };
}

(async () => {
  // 1. Public endpoints — no auth header expected.
  const otp = await req("POST", "/api/auth/send-otp", { phoneNumber: "9999999999" });
  check("send-otp public, returns expiresIn", otp.status === 200 && otp.json?.data?.expiresInSeconds === 300, otp.json);

  const verify = await req("POST", "/api/auth/verify-otp", { phoneNumber: "9999999999", otp: "12345" });
  check("verify-otp returns access+refresh tokens", verify.status === 200 && verify.json?.data?.accessToken && verify.json?.data?.refreshToken, verify.json);
  token = verify.json?.data?.accessToken;
  check("verify-otp user has phoneNumber", verify.json?.data?.user?.phoneNumber === "9999999999", verify.json?.data?.user);

  const signup = await req("POST", "/api/auth/signup", {
    phoneNumber: "9999999999", username: "testuser", password: "pass1234",
    fullName: "Test User", emailId: "test@example.com",
  });
  check("signup returns tokens", signup.status === 201 && signup.json?.data?.accessToken, signup.json);
  token = signup.json?.data?.accessToken || token;

  // 2. Protected endpoint — must require auth.
  const noAuth = await req("GET", "/api/customers");
  check("protected endpoint returns 401 without token", noAuth.status === 401, noAuth.status);

  const me = await req("GET", "/api/profile/me", null, token);
  check("profile/me returns user", me.status === 200 && me.json?.data?.phoneNumber === "9999999999", me.json);

  // 3. Customers.
  const cust = await req("POST", "/api/customers", { name: "Ramesh Kumar", mobile: "9876543210", email: "ramesh@example.com" }, token);
  check("create customer", cust.status === 201 && cust.json?.data?.id, cust.json);
  customerId = cust.json?.data?.id;

  const custList = await req("GET", "/api/customers?search=Ramesh&page=1&limit=10", null, token);
  check("list customers with search", custList.status === 200 && custList.json?.data?.items?.length >= 1, custList.json);

  // 4. Loan.
  const loan = await req("POST", "/api/loans", {
    customerId, title: "Personal Loan", principalPaise: 100000,
    interestRate: 2, interestFrequency: "monthly", startDate: "2026-01-01", dueDate: "2026-12-31",
  }, token);
  check("create loan (paise)", loan.status === 201 && loan.json?.data?.loan?.originalPrincipalPaise === 100000, loan.json);
  loanId = loan.json?.data?.loan?.id;

  const loanList = await req("GET", `/api/loans?customerId=${customerId}`, null, token);
  check("list loans by customer", loanList.status === 200 && loanList.json?.data?.items?.length >= 1, loanList.json);

  // 5. Disbursement.
  const disb = await req("POST", `/api/loans/${loanId}/disbursements`, { amountPaise: 50000, date: "2026-02-01" }, token);
  check("add disbursement (totalGiven increases)", disb.status === 201 && disb.json?.data?.loan?.totalGivenPaise === 150000, disb.json);

  // 6. Interest settings.
  const iset = await req("PATCH", `/api/loans/${loanId}/interest-settings`, { interestRate: 3, interestFrequency: "monthly" }, token);
  check("update interest settings", iset.status === 200 && iset.json?.data?.loan?.interestRate === 3, iset.json);

  // 7. Payment allocation.
  const pay = await req("POST", `/api/loans/${loanId}/payments`, {
    amountReceivedPaise: 30000, principalAllocatedPaise: 20000, interestAllocatedPaise: 10000,
    paymentDate: "2026-03-01",
  }, token);
  check("payment allocation (principal+interest=amount)", pay.status === 201, pay.json);

  // 8. Dashboard.
  const dash = await req("GET", "/api/dashboard/summary?months=6", null, token);
  check("dashboard summary paise totals", dash.status === 200 && typeof dash.json?.data?.totalMoneyGivenPaise === "number", dash.json);

  const recv = await req("GET", "/api/dashboard/receivables", null, token);
  check("dashboard receivables", recv.status === 200 && Array.isArray(recv.json?.data?.customerBreakdowns), recv.json);

  const isum = await req("GET", "/api/dashboard/interest-summary", null, token);
  check("dashboard interest-summary", isum.status === 200 && isum.json?.data?.totalInterestAccruedPaise >= 0, isum.json);

  // 9. Activity.
  const act = await req("GET", "/api/activity?category=all&page=1&limit=10", null, token);
  check("activity list", act.status === 200 && Array.isArray(act.json?.data?.items), act.json);

  // 10. Interest records.
  const irec = await req("GET", "/api/interest-records", null, token);
  check("interest-records list", irec.status === 200 && Array.isArray(irec.json?.data?.items), irec.json);

  // 11. Settings.
  const set = await req("GET", "/api/settings", null, token);
  check("get settings", set.status === 200 && typeof set.json?.data?.reminderLeadDays === "number", set.json);

  const setPatch = await req("PATCH", "/api/settings", { notifyPaymentReminder: false, reminderLeadDays: 5 }, token);
  check("patch settings", setPatch.status === 200 && setPatch.json?.data?.notifyPaymentReminder === false, setPatch.json);

  // 12. Notifications.
  const notif = await req("GET", "/api/notifications?page=1&limit=10", null, token);
  check("list notifications", notif.status === 200 && Array.isArray(notif.json?.data?.items), notif.json);

  // 13. Backup.
  const backup = await req("GET", "/api/backup/export", null, token);
  check("backup export", backup.status === 200 && backup.json?.data?.exportedAt, backup.json);

  // 14. Refresh token.
  const refresh = await req("POST", "/api/auth/refresh-token", { refreshToken: verify.json?.data?.refreshToken });
  check("refresh-token", refresh.status === 200 && refresh.json?.data?.accessToken, refresh.json);

  // 15. Customer ledger.
  const ledger = await req("GET", `/api/customers/${customerId}/ledger`, null, token);
  check("customer ledger", ledger.status === 200 && Array.isArray(ledger.json?.data?.entries), ledger.json);

  // 16. Dues (spec shape).
  const dues = await req("GET", "/api/dues?status=all&page=1&limit=10", null, token);
  check("dues spec shape", dues.status === 200 && typeof dues.json?.data?.totalDuePaise === "number" && Array.isArray(dues.json?.data?.items), dues.json);

  // 17. Transactions list (spec shape).
  const txList = await req("GET", "/api/transactions?page=1&limit=10", null, token);
  check("transactions list spec shape", txList.status === 200 && Array.isArray(txList.json?.data?.items), txList.json);
  const firstTxId = txList.json?.data?.items?.[0]?.id;

  // 18. Transaction detail (spec shape).
  if (firstTxId) {
    const txDetail = await req("GET", `/api/transactions/${firstTxId}`, null, token);
    check("transaction detail spec shape", txDetail.status === 200 && txDetail.json?.data?.transaction, txDetail.json);
  } else {
    check("transaction detail spec shape", false, "no transaction created");
  }

  // 19. Reports summary (spec shape).
  const rep = await req("GET", "/api/reports/summary?preset=all_time", null, token);
  check("reports summary spec shape", rep.status === 200 && typeof rep.json?.data?.totalLendingPaise === "number", rep.json);

  // 20. Reports pdf.
  const pdf = await req("POST", "/api/reports/pdf", { type: "customer_ledger", customerId }, token);
  check("reports pdf", pdf.status === 200 && pdf.json?.data?.type === "customer_ledger", pdf.json);

  console.log(`\n===== ${pass} passed, ${fail} failed =====`);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("FATAL:", e.message);
  process.exit(1);
});
