export class ApiError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export function check(condition: unknown, message: string, status = 400): asserts condition {
  if (!condition) throw new ApiError(message, status);
}
