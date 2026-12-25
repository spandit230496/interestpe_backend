// utils/interestUtils.js
// Interest calculation for the spec's loan domain.
//
// Conventions (from InterestPe_Screen_Wise_API_Spec.docx):
//   - Money is INTEGER PAISE (100 paise = ₹1).
//   - interestRate is a percentage per interestFrequency period.
//   - Interest accrues linearly over the period using a time factor:
//       daily   -> days / 1
//       monthly -> days / 30
//       yearly  -> days / 365
//   - timeFactor is exposed in InterestCalculationRecord (e.g. 0.0667).
//
// This mirrors the client's SimpleInterestEngine semantics on the server so the
// immutable records agree with what the app displays.

function periodDays(frequency, start, end) {
  const s = new Date(start);
  const e = new Date(end);
  const days = Math.max(0, Math.round((e - s) / (1000 * 60 * 60 * 24)));
  return days;
}

function timeFactor(frequency, days) {
  switch (frequency) {
    case "daily":
      return days / 1;
    case "yearly":
      return days / 365;
    case "monthly":
    default:
      return days / 30;
  }
}

// Compute interest paise on a principal (paise) for a period.
// principalPaise and interestRate are provided; returns integer paise.
function calculateInterestPaise(principalPaise, ratePercent, frequency, startDate, endDate) {
  const p = Number(principalPaise) || 0;
  const r = Number(ratePercent) || 0;
  const days = periodDays(frequency, startDate, endDate);
  const tf = timeFactor(frequency, days);
  // interest = principal * (rate/100) * timeFactor
  const interest = (p / 100) * r * tf; // p/100 = rupees; *rate% *tf -> rupees
  return Math.round(interest);
}

module.exports = {
  periodDays,
  timeFactor,
  calculateInterestPaise,
};
