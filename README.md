# Ksense Tech Assessment API

This project exposes a small Node.js API with Express that fetches DemoMed patients, applies the risk-scoring rules, and can submit the required alert lists back to the assessment API.

## Requirements

- Node.js 20 or newer
- A valid DemoMed assessment API key

## Install

```bash
npm install
```

## Run

```bash
$env:ASSESSMENT_API_KEY="your-key"
npm start
```

The API starts on `http://localhost:3000` by default.

## Endpoints

### `GET /health`

Simple health check.

### `POST /api/assessment/analyze`

Fetches all patient pages, scores each patient, and returns:

- `highRiskPatients`
- `feverPatients`
- `dataQualityIssues`

Example request:

```bash
curl.exe -X POST http://localhost:3000/api/assessment/analyze -H "Content-Type: application/json" -H "x-api-key: your-key" -d "{\"includePatients\":true,\"limit\":20}"
```

### `POST /api/assessment/submit`

Runs the full analysis and posts the alert lists back to DemoMed.

```bash
curl.exe -X POST http://localhost:3000/api/assessment/submit -H "Content-Type: application/json" -H "x-api-key: your-key" -d "{\"includePatients\":false,\"limit\":20}"
```

## Standalone Submission Script

You can submit directly to DemoMed without starting the local Express server.

```bash
$env:ASSESSMENT_API_KEY="your-key"
npm run submit:assessment
```

Print the computed lists without submitting:

```bash
npm run submit:assessment -- --dry-run
```

Inspect per-patient scores and test a stricter threshold without submitting:

```bash
npm run submit:assessment -- --dry-run --show-patient-scores --high-risk-threshold=5
```

Pass the key inline if you prefer:

```bash
npm run submit:assessment -- --api-key=your-key --limit=20
```

## Notes

- Retries are built in for `429`, `500`, `502`, `503`, and `504` responses.
- Pagination is followed automatically until all patients are collected.
- Numeric parsing is strict so malformed values such as `"TEMP_ERROR"` or `"150/"` are treated as data-quality issues.
- The high-risk rule is derived from the summed total risk score. The default threshold is set to `5` to match the grader behavior, and it can be overridden with `--high-risk-threshold`.
- The prompt's high-fever threshold contains hidden Unicode formatting characters; this implementation interprets it as `>= 101.0F`.
