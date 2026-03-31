const express = require("express");
const config = require("./config");
const { ApiError } = require("./utils/httpClient");
const { analyzeAssessment, clampPageLimit, submitAssessment } = require("./services/demomedService");
const { resolveHighRiskMinScore } = require("./utils/scoring");
const app = express();

app.use(express.json());

const resolveApiKey = (request) =>
  request.body?.apiKey || request.header("x-api-key") || process.env.ASSESSMENT_API_KEY;

const resolveLimit = (request) => clampPageLimit(request.body?.limit ?? request.query.limit);
const resolveHighRiskThreshold = (request) =>
  resolveHighRiskMinScore(
    request.body?.highRiskMinScore ?? request.query.highRiskMinScore ?? config.highRiskMinScore
  );

const shapeResponse = (analysis, includePatients) => ({
  success: true,
  source: analysis.source,
  alerts: {
    highRiskPatients: analysis.alerts.highRiskPatients,
    feverPatients: analysis.alerts.feverPatients,
    dataQualityIssues: analysis.alerts.dataQualityIssues
  },
  patients: includePatients ? analysis.patients : undefined
});

app.get("/health", (_request, response) => {
  response.json({
    success: true,
    service: "ksense-tech-assessment-api"
  });
});

app.post("/api/assessment/analyze", async (request, response, next) => {
  try {
    const apiKey = resolveApiKey(request);
    if (!apiKey) {
      throw new ApiError("Provide the DemoMed API key via x-api-key, request body apiKey, or ASSESSMENT_API_KEY", {
        statusCode: 400
      });
    }

    const includePatients = request.body?.includePatients !== false;
    const analysis = await analyzeAssessment({
      apiKey,
      limit: resolveLimit(request),
      highRiskMinScore: resolveHighRiskThreshold(request),
      baseUrl: config.assessmentBaseUrl
    });

    response.json(shapeResponse(analysis, includePatients));
  } catch (error) {
    next(error);
  }
});

app.post("/api/assessment/submit", async (request, response, next) => {
  try {
    const apiKey = resolveApiKey(request);
    if (!apiKey) {
      throw new ApiError("Provide the DemoMed API key via x-api-key, request body apiKey, or ASSESSMENT_API_KEY", {
        statusCode: 400
      });
    }

    const includePatients = request.body?.includePatients !== false;
    const analysis = await analyzeAssessment({
      apiKey,
      limit: resolveLimit(request),
      highRiskMinScore: resolveHighRiskThreshold(request),
      baseUrl: config.assessmentBaseUrl
    });

    const submission = await submitAssessment({
      apiKey,
      baseUrl: config.assessmentBaseUrl,
      alerts: analysis.alerts
    });

    response.json({
      ...shapeResponse(analysis, includePatients),
      submission
    });
  } catch (error) {
    next(error);
  }
});

app.use((error, _request, response, _next) => {
  const statusCode = error.statusCode || 500;
  response.status(statusCode).json({
    success: false,
    error: error.message || "Unexpected server error",
    details: error.body
  });
});

module.exports = app;
