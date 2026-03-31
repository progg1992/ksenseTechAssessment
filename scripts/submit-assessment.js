#!/usr/bin/env node

const { analyzeAssessment, submitAssessment } = require( "../src/services/demomedService");
const parseArgs = (argv) => {
  const options = {
    dryRun: false,
    showPatientScores: false
  };

  for (const argument of argv) {
    if (argument === "--dry-run") {
      options.dryRun = true;
      continue;
    }

    if (argument === "--help" || argument === "-h") {
      options.help = true;
      continue;
    }

    if (argument === "--show-patient-scores") {
      options.showPatientScores = true;
      continue;
    }

    if (!argument.startsWith("--")) {
      continue;
    }

    const [rawKey, ...rawValueParts] = argument.slice(2).split("=");
    if (!rawKey) {
      continue;
    }

    options[rawKey] = rawValueParts.join("=");
  }

  return options;
};

const printUsage = () => {
  console.log(
    [
      "Usage:",
      "  node scripts/submit-assessment.js [--api-key=YOUR_KEY] [--limit=20] [--dry-run]",
      "",
      "Options:",
      "  --api-key   DemoMed assessment API key. Falls back to ASSESSMENT_API_KEY.",
      "  --limit     Page size for patient fetches (1-20). Default: 20.",
      "  --base-url  Override the assessment API base URL.",
      "  --dry-run   Analyze and print alert lists without submitting.",
      "  --high-risk-threshold  Minimum total score treated as high risk. Default: 5.",
      "  --show-patient-scores  Include per-patient component scores in the output."
    ].join("\n")
  );
};

async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    printUsage();
    return;
  }

  const apiKey = options["api-key"] || process.env.ASSESSMENT_API_KEY;
  if (!apiKey) {
    throw new Error("Missing API key. Pass --api-key=YOUR_KEY or set ASSESSMENT_API_KEY.");
  }

  const limit = options.limit ? Number.parseInt(options.limit, 10) : undefined;
  const baseUrl = options["base-url"];
  const highRiskMinScore = options["high-risk-threshold"]
    ? Number.parseInt(options["high-risk-threshold"], 10)
    : undefined;

  const analysis = await analyzeAssessment({
    apiKey,
    limit,
    baseUrl,
    highRiskMinScore
  });

  const output = {
    source: analysis.source,
    alerts: {
      high_risk_patients: analysis.alerts.highRiskPatients,
      fever_patients: analysis.alerts.feverPatients,
      data_quality_issues: analysis.alerts.dataQualityIssues
    }
  };

  if (options.showPatientScores) {
    output.risk_score_distribution = analysis.alerts.riskScoreDistribution;
    output.patient_scores = [...analysis.patients]
      .sort(
        (left, right) => right.totalRiskScore - left.totalRiskScore || left.patientId.localeCompare(right.patientId)
      )
      .map((patient) => ({
        patient_id: patient.patientId,
        total_risk_score: patient.totalRiskScore,
        blood_pressure_score: patient.bloodPressureScore,
        temperature_score: patient.temperatureScore,
        age_score: patient.ageScore,
        high_risk: patient.highRisk,
        data_quality_issue: patient.dataQualityIssue
      }));
  }

  if (options.dryRun) {
    console.log(JSON.stringify(output, null, 2));
    return;
  }

  const submission = await submitAssessment({
    apiKey,
    baseUrl,
    alerts: analysis.alerts
  });

  console.log(
    JSON.stringify(
      {
        ...output,
        submission: submission.response
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  const payload = {
    success: false,
    error: error.message
  };

  if (error.statusCode) {
    payload.statusCode = error.statusCode;
  }

  if (error.body !== undefined) {
    payload.details = error.body;
  }

  console.error(JSON.stringify(payload, null, 2));
  process.exitCode = 1;
});
