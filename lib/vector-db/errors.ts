export class VectorDBError extends Error {
  constructor(
    message: string,
    public code: string,
    public originalError?: Error
  ) {
    super(message);
    this.name = "VectorDBError";
  }
}

export class DocumentProcessingError extends Error {
  constructor(
    message: string,
    public documentId?: string,
    public originalError?: Error
  ) {
    super(message);
    this.name = "DocumentProcessingError";
  }
}

export class QueryError extends Error {
  constructor(
    message: string,
    public notebookId: string,
    public query: string,
    public originalError?: Error
  ) {
    super(message);
    this.name = "QueryError";
  }
}
