import { QdrantClient } from "@qdrant/js-client-rest";
import { QdrantVectorStore } from "@langchain/qdrant";
import { OpenAIEmbeddings } from "@langchain/openai";
import { Document } from "langchain/document";

export interface VectorDBConfig {
  url?: string;
  apiKey?: string;
  collectionName?: string;
}

export interface DocumentMetadata {
  notebook_id: string;
  document_id: string;
  document_name: string;
  document_type: string;
  user_id?: string;
  chunk_index: number;
  total_chunks: number;
  upload_timestamp: string;
  page_number?: number;
  total_pages?: number;
  url?: string;
  source?: string;
  [key: string]: string | number | boolean | undefined;
}

export interface QueryOptions {
  limit?: number;
  userId?: string;
  documentType?: string;
  documentId?: string;
  dateRange?: {
    start: string;
    end: string;
  };
}

export interface QueryFilter {
  must: Array<{
    key: string;
    match?: { value: string | number | boolean };
    range?: { gte?: string | number; lte?: string | number };
  }>;
}

class VectorDBManager {
  private static instance: VectorDBManager;
  private client: QdrantClient;
  private embeddings: OpenAIEmbeddings;
  private collectionName: string;
  private isInitialized: boolean = false;

  private constructor(config: VectorDBConfig = {}) {
    this.collectionName = config.collectionName || "notebooks";

    const qdrantUrl = config.url || process.env.QDRANT_URL;
    const apiKey = config.apiKey || process.env.QDRANT_API_KEY;

    this.client = new QdrantClient({
      url: qdrantUrl,
      apiKey: apiKey,
    });

    this.embeddings = new OpenAIEmbeddings({
      model: "text-embedding-3-large",
      apiKey: process.env.OPENAI_API_KEY,
    });
  }

  public static getInstance(config?: VectorDBConfig): VectorDBManager {
    if (!VectorDBManager.instance) {
      VectorDBManager.instance = new VectorDBManager(config);
    }
    return VectorDBManager.instance;
  }

  public async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      await this.ensureCollectionExists();
      await this.createIndexes();
      this.isInitialized = true;
      console.log("VectorDB initialized successfully");
    } catch (error) {
      console.error("Failed to initialize VectorDB:", error);
      throw error;
    }
  }

  private async ensureCollectionExists(): Promise<void> {
    try {
      const collections = await this.client.getCollections();
      const collectionExists = collections.collections.some(
        (col) => col.name === this.collectionName
      );

      console.log("collectionExists", collectionExists);

      if (!collectionExists) {
        await this.client.createCollection(this.collectionName, {
          vectors: {
            size: 3072, // text-embedding-3-large
            distance: "Cosine",
          },
        });
        console.log(`Collection ${this.collectionName} created`);
      }
    } catch (error) {
      console.error("Error ensuring collection exists:", error);
      throw error;
    }
  }

  private async createIndexes(): Promise<void> {
    const indexes = [
      { field: "metadata.notebook_id", type: "keyword" as const },
      { field: "metadata.document_id", type: "keyword" as const },
      { field: "metadata.user_id", type: "keyword" as const },
      { field: "metadata.document_type", type: "keyword" as const },
      { field: "metadata.upload_timestamp", type: "datetime" as const },
      { field: "metadata.chunk_index", type: "integer" as const },
      { field: "metadata.page_number", type: "integer" as const },
    ];

    for (const index of indexes) {
      try {
        await this.client.createPayloadIndex(this.collectionName, {
          field_name: index.field,
          field_schema: index.type,
        });
      } catch (error) {
        // Index might already exist, continue
        if (
          !(error instanceof Error && error.message?.includes("already exists"))
        ) {
          const errorMsg =
            error instanceof Error ? error.message : String(error);
          console.warn(`Warning creating index ${index.field}:`, errorMsg);
        }
      }
    }
  }

  public getVectorStore(): QdrantVectorStore {
    if (!this.isInitialized) {
      throw new Error("VectorDB not initialized. Call initialize() first.");
    }

    return new QdrantVectorStore(this.embeddings, {
      client: this.client,
      collectionName: this.collectionName,
    });
  }

  public getClient(): QdrantClient {
    return this.client;
  }

  public async addDocuments(documents: Document[]): Promise<void> {
    if (!this.isInitialized) {
      throw new Error("VectorDB not initialized. Call initialize() first.");
    }

    try {
      const vectorStore = this.getVectorStore();
      await vectorStore.addDocuments(documents);
    } catch (error) {
      console.error("Error adding documents:", error);
      throw error;
    }
  }

  public async queryNotebook(
    notebookId: string,
    question: string,
    options: QueryOptions = {}
  ): Promise<Document[]> {
    if (!this.isInitialized) {
      throw new Error("VectorDB not initialized. Call initialize() first.");
    }

    try {
      const filter = this.buildFilter(notebookId, options);
      console.log("filter", filter, filter?.must?.[0]?.match);
      const vectorStore = this.getVectorStore();

      return await vectorStore.similaritySearch(
        question,
        options.limit || 5,
        filter
      );
    } catch (error) {
      console.error("Error querying notebook:", error?.data?.status);
      throw error;
    }
  }

  private buildFilter(notebookId: string, options: QueryOptions): QueryFilter {
    const filter: QueryFilter = {
      must: [
        {
          key: "metadata.notebook_id",
          match: { value: notebookId },
        },
      ],
    };

    if (options.userId) {
      filter.must.push({
        key: "user_id",
        match: { value: options.userId },
      });
    }

    if (options.documentType) {
      filter.must.push({
        key: "document_type",
        match: { value: options.documentType },
      });
    }

    if (options.documentId) {
      filter.must.push({
        key: "document_id",
        match: { value: options.documentId },
      });
    }

    if (options.dateRange) {
      filter.must.push({
        key: "upload_timestamp",
        range: {
          gte: options.dateRange.start,
          lte: options.dateRange.end,
        },
      });
    }

    return filter;
  }

  public async deleteDocument(
    notebookId: string,
    documentId: string
  ): Promise<void> {
    try {
      await this.client.delete(this.collectionName, {
        filter: {
          must: [
            { key: "metadata.notebook_id", match: { value: notebookId } },
            { key: "metadata.document_id", match: { value: documentId } },
          ],
        },
      });
    } catch (error) {
      console.error("Error deleting document:", error);
      throw error;
    }
  }

  public async deleteNotebook(notebookId: string): Promise<void> {
    try {
      await this.client.delete(this.collectionName, {
        filter: {
          must: [{ key: "notebook_id", match: { value: notebookId } }],
        },
      });
    } catch (error) {
      console.error("Error deleting notebook:", error);
      throw error;
    }
  }

  public async getNotebookStats(notebookId: string): Promise<{
    totalChunks: number;
    documentCount: number;
    documents: Array<{
      id: string;
      name: string;
      type: string;
      chunks: number;
    }>;
  }> {
    try {
      // Get total chunks
      const totalResult = await this.client.count(this.collectionName, {
        filter: {
          must: [{ key: "notebook_id", match: { value: notebookId } }],
        },
      });

      // Get document breakdown (this is a simplified approach)
      // In production, you might want to maintain this in a separate database
      const scrollResult = await this.client.scroll(this.collectionName, {
        filter: {
          must: [{ key: "notebook_id", match: { value: notebookId } }],
        },
        limit: 1000, // Adjust based on your needs
        with_payload: true,
      });

      const documentMap = new Map<
        string,
        {
          id: string;
          name: string;
          type: string;
          chunks: number;
        }
      >();

      scrollResult.points.forEach((point) => {
        const payload = point.payload as DocumentMetadata;
        const docId = payload.document_id;

        if (!documentMap.has(docId)) {
          documentMap.set(docId, {
            id: docId,
            name: payload.document_name,
            type: payload.document_type,
            chunks: 0,
          });
        }

        documentMap.get(docId)!.chunks++;
      });

      return {
        totalChunks: totalResult.count,
        documentCount: documentMap.size,
        documents: Array.from(documentMap.values()),
      };
    } catch (error) {
      console.error("Error getting notebook stats:", error);
      throw error;
    }
  }
}

export default VectorDBManager;
