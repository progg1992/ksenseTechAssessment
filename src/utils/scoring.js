const strictNumberPattern = /^[+-]?\d+(?:\.\d+)?$/;
const bloodPressurePattern = /^\s*(\d+)\s*\/\s*(\d+)\s*$/;
const defaultHighRiskMinScore = 4;

const coerceFiniteNumber = (value) => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed || !strictNumberPattern.test(trimmed)) {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
};

const parseBloodPressure = (value) => {
  if (typeof value !== "string") {
    return null;
  }

  const match = value.match(bloodPressurePattern);
  if (!match) {
    return null;
  }

  return {
    systolic: Number(match[1]),
    diastolic: Number(match[2])
  };
};

const classifySystolic = (systolic) => {
  if (systolic >= 140) {
    return 4;
  }

  if (systolic >= 130) {
    return 3;
  }

  if (systolic >= 120) {
    return 2;
  }

  return 1;
};

const classifyDiastolic = (diastolic) => {
  if (diastolic >= 90) {
    return 4;
  }

  if (diastolic >= 80) {
    return 3;
  }

  return 1;
};

function scoreBloodPressure(value) {
  const reading = parseBloodPressure(value);
  if (!reading) {
    return {
      score: 0,
      valid: false,
      systolic: null,
      diastolic: null
    };
  }

  return {
    score: Math.max(classifySystolic(reading.systolic), classifyDiastolic(reading.diastolic)),
    valid: true,
    systolic: reading.systolic,
    diastolic: reading.diastolic
  };
}

function scoreTemperature(value) {
  const temperature = coerceFiniteNumber(value);
  if (temperature === null) {
    return {
      score: 0,
      valid: false,
      temperature: null
    };
  }

  if (temperature >= 101.0) {
    return {
      score: 2,
      valid: true,
      temperature
    };
  }

  if (temperature >= 99.6) {
    return {
      score: 1,
      valid: true,
      temperature
    };
  }

  return {
    score: 0,
    valid: true,
    temperature
  };
}

function scoreAge(value) {
  const age = coerceFiniteNumber(value);
  if (age === null) {
    return {
      score: 0,
      valid: false,
      age: null
    };
  }

  return {
    score: age > 65 ? 2 : 1,
    valid: true,
    age
  };
}

const normalizePatientId = (value, index) => {
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  return `UNKNOWN_${index + 1}`;
};

const resolveHighRiskMinScore = (value) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : defaultHighRiskMinScore;
};

const isHighRisk = (totalRiskScore, options = {}) =>
  totalRiskScore >= resolveHighRiskMinScore(options.highRiskMinScore);

function evaluatePatient(patient, index = 0, options = {}) {
  const patientId = normalizePatientId(patient?.patient_id ?? patient?.patientId ?? patient?.id, index);
  const bloodPressure = scoreBloodPressure(patient?.blood_pressure ?? patient?.bloodPressure);
  const temperature = scoreTemperature(patient?.temperature);
  const age = scoreAge(patient?.age);

  const totalRiskScore = bloodPressure.score + temperature.score + age.score;
  const dataQualityIssue = !bloodPressure.valid || !temperature.valid || !age.valid;
  const fever = temperature.valid && temperature.temperature >= 99.6;
  const highRisk = isHighRisk(totalRiskScore, options);

  return {
    patientId,
    totalRiskScore,
    bloodPressureScore: bloodPressure.score,
    temperatureScore: temperature.score,
    ageScore: age.score,
    fever,
    highRisk,
    dataQualityIssue,
    normalized: {
      age: age.age,
      temperature: temperature.temperature,
      systolic: bloodPressure.systolic,
      diastolic: bloodPressure.diastolic
    },
    raw: patient
  };
}

const sortIds = (ids) => [...new Set(ids)].sort((left, right) => left.localeCompare(right));

const summarizeRiskScores = (patientResults) =>
  patientResults.reduce((distribution, result) => {
    const key = String(result.totalRiskScore);
    distribution[key] = (distribution[key] ?? 0) + 1;
    return distribution;
  }, {});

function buildAlertLists(patients, options = {}) {
  const highRiskMinScore = resolveHighRiskMinScore(options.highRiskMinScore);
  const patientResults = patients.map((patient, index) =>
    evaluatePatient(patient, index, { highRiskMinScore })
  );

  return {
    patientResults,
    highRiskMinScore,
    riskScoreDistribution: summarizeRiskScores(patientResults),
    highRiskPatients: sortIds(
      patientResults.filter((result) => result.highRisk).map((result) => result.patientId)
    ),
    feverPatients: sortIds(
      patientResults.filter((result) => result.fever).map((result) => result.patientId)
    ),
    dataQualityIssues: sortIds(
      patientResults.filter((result) => result.dataQualityIssue).map((result) => result.patientId)
    )
  };
}

module.exports = {
  buildAlertLists,
  coerceFiniteNumber,
  evaluatePatient,
  isHighRisk,
  resolveHighRiskMinScore,
  scoreAge,
  scoreBloodPressure,
  scoreTemperature
};
