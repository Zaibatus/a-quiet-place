export const ErrorCode = {
  PAYWALLED: 'E_PAYWALLED',
  BOUNCED_SENDER_NOT_APPROVED: 'E_BOUNCED_SENDER_NOT_APPROVED',
  EPUB_TOO_LARGE: 'E_EPUB_TOO_LARGE',
  EXTRACTION_FAILED: 'E_EXTRACTION_FAILED',
  RATE_LIMITED: 'E_RATE_LIMITED',
  INVALID_KINDLE_EMAIL: 'E_INVALID_KINDLE_EMAIL',
  COVER_GENERATION_FAILED: 'E_COVER_GENERATION_FAILED',
  UNAUTHORIZED: 'E_UNAUTHORIZED',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export class AqpError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AqpError';
  }
}
