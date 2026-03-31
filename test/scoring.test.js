const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildAlertLists,
  evaluatePatient,
  isHighRisk,
  scoreAge,
  scoreBloodPressure,
  scoreTemperature
} = require("../src/utils/scoring");

test("blood pressure scoring uses the higher stage when readings differ", () => {
  assert.equal(scoreBloodPressure("118/79").score, 1);
  assert.equal(scoreBloodPressure("125/79").score, 2);
  assert.equal(scoreBloodPressure("118/84").score, 3);
  assert.equal(scoreBloodPressure("145/85").score, 4);
});

test("blood pressure scoring marks malformed values as invalid", () => {
  const invalid = scoreBloodPressure("150/");
  assert.equal(invalid.score, 0);
  assert.equal(invalid.valid, false);
});

test("temperature scoring handles normal, low fever, high fever, and invalid values", () => {
  assert.equal(scoreTemperature(98.6).score, 0);
  assert.equal(scoreTemperature("100.8").score, 1);
  assert.equal(scoreTemperature("101.2").score, 2);
  assert.equal(scoreTemperature("TEMP_ERROR").valid, false);
});

test("age scoring handles numeric and malformed values", () => {
  assert.equal(scoreAge(35).score, 1);
  assert.equal(scoreAge("65").score, 1);
  assert.equal(scoreAge("67").score, 2);
  assert.equal(scoreAge("unknown").valid, false);
});

test("patient evaluation combines scores and flags alert categories", () => {
  const result = evaluatePatient({
    patient_id: "DEMO001",
    age: 70,
    blood_pressure: "145/95",
    temperature: 101.3
  });

  assert.equal(result.totalRiskScore, 8);
  assert.equal(result.highRisk, true);
  assert.equal(result.fever, true);
  assert.equal(result.dataQualityIssue, false);
});

test("high risk is derived from the summed total score and configurable threshold", () => {
  const patient = {
    patient_id: "DEMO050",
    age: 40,
    blood_pressure: "130/80",
    temperature: 98.6
  };

  const defaultThreshold = evaluatePatient(patient);
  const stricterThreshold = evaluatePatient(patient, 0, { highRiskMinScore: 5 });

  assert.equal(defaultThreshold.totalRiskScore, 4);
  assert.equal(defaultThreshold.highRisk, true);
  assert.equal(stricterThreshold.totalRiskScore, 4);
  assert.equal(stricterThreshold.highRisk, false);
  assert.equal(isHighRisk(4, { highRiskMinScore: 4 }), true);
  assert.equal(isHighRisk(4, { highRiskMinScore: 5 }), false);
});

test("alert list builder aggregates patient ids deterministically", () => {
  const alerts = buildAlertLists([
    {
      patient_id: "DEMO003",
      age: 67,
      blood_pressure: "122/79",
      temperature: 98.8
    },
    {
      patient_id: "DEMO001",
      age: "unknown",
      blood_pressure: "INVALID",
      temperature: "TEMP_ERROR"
    },
    {
      patient_id: "DEMO002",
      age: 70,
      blood_pressure: "141/91",
      temperature: 100.2
    }
  ]);

  assert.deepEqual(alerts.highRiskPatients, ["DEMO002", "DEMO003"]);
  assert.deepEqual(alerts.feverPatients, ["DEMO002"]);
  assert.deepEqual(alerts.dataQualityIssues, ["DEMO001"]);
});
