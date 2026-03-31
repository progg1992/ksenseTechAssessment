const config = require("../config");
const { ApiError, requestJson } = require("../utils/httpClient");
const { buildAlertLists } = require("../utils/scoring");

const toPositiveInteger = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const clampPageLimit = (value) => Math.min(toPositiveInteger(value, config.defaultPageLimit), 20);

const extractPatientsResponse = (payload) => {
  const data = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.patients)
        ? payload.patients
        : [];

  const pagination = payload?.pagination ?? {};
  const page = toPositiveInteger(pagination.page ?? payload?.page, null);
  const limit = clampPageLimit(
    (pagination.limit ?? payload?.limit ?? data.length) || config.defaultPageLimit
  );
  const totalPages = toPositiveInteger(pagination.totalPages ?? payload?.totalPages, null);
  const hasNext =
    typeof pagination.hasNext === "boolean"
      ? pagination.hasNext
      : totalPages !== null && page !== null
        ? page < totalPages
        : data.length >= limit;

  return {
    data,
    pagination: {
      page,
      limit,
      totalPages,
      hasNext
    },
    metadata: payload?.metadata ?? null
  };
};

async function fetchAllPatients({ apiKey, limit = config.defaultPageLimit, baseUrl = config.assessmentBaseUrl }) {
  if (!apiKey) {
    throw new ApiError("DemoMed API key is required", { statusCode: 400 });
  }

  const pageLimit = clampPageLimit(limit);
  const patients = [];
  const requestIds = [];
  const pagesFetched = [];

  for (let page = 1; page <= 100; page += 1) {
    const url = `${baseUrl}/patients?page=${page}&limit=${pageLimit}`;
    const payload = await requestJson(
      url,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          "x-api-key": apiKey
        }
      },
      {
        retries: config.retryAttempts,
        initialDelayMs: config.initialRetryDelayMs
      }
    );

    const normalized = extractPatientsResponse(payload);
    patients.push(...normalized.data);
    pagesFetched.push(page);

    if (normalized.metadata?.requestId) {
      requestIds.push(normalized.metadata.requestId);
    }

    if (!normalized.pagination.hasNext || normalized.data.length === 0) {
      return {
        patients,
        pagesFetched,
        totalPages: normalized.pagination.totalPages,
        requestIds
      };
    }
  }

  throw new ApiError("Patient pagination exceeded the safety limit", { statusCode: 502 });
}

async function analyzeAssessment(options = {}) {
  const fetchedPatients = await fetchAllPatients(options);
  const highRiskMinScore = options.highRiskMinScore ?? config.highRiskMinScore;
  const alerts = buildAlertLists(fetchedPatients.patients, { highRiskMinScore });

  return {
    alerts,
    patients: alerts.patientResults,
    source: {
      baseUrl: options.baseUrl ?? config.assessmentBaseUrl,
      pageLimit: clampPageLimit(options.limit),
      highRiskMinScore,
      pagesFetched: fetchedPatients.pagesFetched,
      totalPages: fetchedPatients.totalPages,
      totalPatients: fetchedPatients.patients.length,
      requestIds: fetchedPatients.requestIds
    }
  };
}

async function submitAssessment({
  apiKey,
  baseUrl = config.assessmentBaseUrl,
  alerts
}) {
  if (!apiKey) {
    throw new ApiError("DemoMed API key is required", { statusCode: 400 });
  }

  const payload = {
    high_risk_patients: alerts.highRiskPatients,
    fever_patients: alerts.feverPatients,
    data_quality_issues: alerts.dataQualityIssues
  };

  const response = await requestJson(
    `${baseUrl}/submit-assessment`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-api-key": apiKey
      },
      body: JSON.stringify(payload)
    },
    {
      retries: config.retryAttempts,
      initialDelayMs: config.initialRetryDelayMs
    }
  );

  return {
    payload,
    response
  };
}

module.exports = {
  analyzeAssessment,
  clampPageLimit,
  submitAssessment
};
