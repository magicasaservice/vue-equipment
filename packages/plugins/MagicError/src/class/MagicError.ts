export class MagicError extends Error {
  public readonly errorCode: string | number
  public readonly timestamp: number
  public readonly source: string

  constructor(
    message: string,
    errorCode: string | number,
    source: string,
    options?: ErrorOptions
  ) {
    super(message, options)

    this.name = 'MagicError'
    this.errorCode = errorCode
    this.timestamp = Date.now()
    this.source = source

    // Not every browser supports it, and only Node’s types declare it
    if (
      'captureStackTrace' in Error &&
      typeof Error.captureStackTrace === 'function'
    ) {
      Error.captureStackTrace(this, MagicError)
    }
  }
}
