import { DocumentMetadata } from "./client";

// lib/vector-db/types.ts
export interface NotebookDocument {
  id: string;
  name: string;
  type: string;
  size?: number;
  chunks: number;
  uploadTimestamp: string;
  userId?: string;
}

export interface NotebookInfo {
  id: string;
  userId?: string;
  documents: NotebookDocument[];
  totalChunks: number;
  createdAt: string;
  lastModified: string;
}

export interface SearchResult {
  content: string;
  score: number;
  metadata: DocumentMetadata;
  documentName: string;
  pageNumber?: number;
  chunkIndex: number;
}

export interface ChatContext {
  notebookId: string;
  userId?: string;
  maxTokens?: number;
  temperature?: number;
  includeDocumentNames?: boolean;
  documentFilters?: string[];
}
