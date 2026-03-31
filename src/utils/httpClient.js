class ApiError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = "ApiError";
    this.statusCode = options.statusCode;
    this.body = options.body;
    this.url = options.url;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const parseRetryAfterMs = (value) => {
  if (!value) {
    return null;
  }

  const seconds = Number(value);
  if (Number.isFinite(seconds)) {
    return Math.max(seconds * 1000, 0);
  }

  const dateMs = Date.parse(value);
  if (Number.isNaN(dateMs)) {
    return null;
  }

  return Math.max(dateMs - Date.now(), 0);
};

const parseJsonBody = async (response) => {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const isRetriableStatus = (statusCode) =>
  statusCode === 429 || statusCode === 500 || statusCode === 502 || statusCode === 503 || statusCode === 504;

async function requestJson(url, options = {}, retryOptions = {}) {
  const retries = retryOptions.retries ?? 5;
  const initialDelayMs = retryOptions.initialDelayMs ?? 500;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, options);
      const body = await parseJsonBody(response);

      if (response.ok) {
        return body;
      }

      if (!isRetriableStatus(response.status) || attempt === retries) {
        throw new ApiError(`Request failed with status ${response.status}`, {
          statusCode: response.status,
          body,
          url
        });
      }

      const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"));
      const backoffMs = retryAfterMs ?? initialDelayMs * 2 ** attempt;
      const jitterMs = Math.floor(Math.random() * 150);
      await sleep(backoffMs + jitterMs);
    } catch (error) {
      const isLastAttempt = attempt === retries;
      const canRetry = !(error instanceof ApiError) && !isLastAttempt;

      if (!canRetry) {
        if (error instanceof ApiError) {
          throw error;
        }

        throw new ApiError(error.message || "Network request failed", { url });
      }

      const backoffMs = initialDelayMs * 2 ** attempt;
      const jitterMs = Math.floor(Math.random() * 150);
      await sleep(backoffMs + jitterMs);
    }
  }

  throw new ApiError("Request failed after retries", { url });
}

module.exports = {
  ApiError,
  requestJson
};
