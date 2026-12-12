const BASE = "/api/v1";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.details = details;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  rawBody?: Blob;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

interface ErrorBody {
  code?: string;
  message?: string;
  fields?: Record<string, string>;
  details?: Record<string, unknown>;
}

const NETWORK_MESSAGE =
  "ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید.";
const UNKNOWN_MESSAGE = "خطایی رخ داد. لطفاً دوباره تلاش کنید.";

export async function apiFetch<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const hasJson = options.body !== undefined;
  const raw = options.rawBody;

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method: options.method ?? "GET",
      credentials: "include",
      headers: {
        ...(hasJson ? { "Content-Type": "application/json" } : {}),
        ...(raw ? { "Content-Type": raw.type } : {}),
        ...options.headers,
      },
      body: raw ?? (hasJson ? JSON.stringify(options.body) : undefined),
      signal: options.signal,
    });
  } catch {
    if (options.signal?.aborted)
      throw new DOMException("Aborted", "AbortError");
    throw new ApiError(0, "NETWORK_ERROR", NETWORK_MESSAGE);
  }

  if (response.status === 204) return undefined as T;

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const body = (data ?? {}) as ErrorBody;
    throw new ApiError(
      response.status,
      body.code ?? "UNKNOWN_ERROR",
      body.message ?? UNKNOWN_MESSAGE,
      body.fields,
      body.details,
    );
  }

  return data as T;
}
