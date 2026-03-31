const toPositiveInteger = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

module.exports = {
  assessmentBaseUrl:
    process.env.ASSESSMENT_BASE_URL || "https://assessment.ksensetech.com/api",
  defaultPageLimit: Math.min(toPositiveInteger(process.env.ASSESSMENT_PAGE_LIMIT, 20), 20),
  highRiskMinScore: toPositiveInteger(process.env.ASSESSMENT_HIGH_RISK_MIN_SCORE, 5),
  retryAttempts: toPositiveInteger(process.env.ASSESSMENT_RETRY_ATTEMPTS, 6),
  initialRetryDelayMs: toPositiveInteger(process.env.ASSESSMENT_INITIAL_DELAY_MS, 500),
  port: toPositiveInteger(process.env.PORT, 3000)
};
