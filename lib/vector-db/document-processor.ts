import { Document } from "langchain/document";
import { v4 as uuidv4 } from "uuid";
import { DocumentMetadata } from "./client";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";

export interface ChunkingOptions {
  chunkSize?: number;
  overlap?: number;
  preserveFormatting?: boolean;
  separators?: string[];
}

export interface DocumentProcessingResult {
  documents: Document[];
  documentId: string;
  totalChunks: number;
  processingTime: number;
}

export class DocumentProcessor {
  private static readonly DEFAULT_CHUNK_SIZE = 1000;
  private static readonly DEFAULT_OVERLAP = 200;

  private static createTextSplitter(options: ChunkingOptions = {}) {
    const {
      chunkSize = this.DEFAULT_CHUNK_SIZE,
      overlap = this.DEFAULT_OVERLAP,
      separators,
    } = options;

    return new RecursiveCharacterTextSplitter({
      chunkSize,
      chunkOverlap: overlap,
      separators: separators || [
        "\n\n", // Paragraphs
        "\n", // Lines
        " ", // Words
        "", // Characters
      ],
    });
  }

  public static async chunkText(
    content: string,
    options: ChunkingOptions = {}
  ): Promise<Document[]> {
    const splitter = this.createTextSplitter(options);

    const tempDoc = new Document({
      pageContent: content,
      metadata: {},
    });

    return await splitter.splitDocuments([tempDoc]);
  }

  public static async processTextDocument(
    content: string,
    notebookId: string,
    userId?: string,
    options: ChunkingOptions & {
      documentName?: string;
      source?: string;
    } = {}
  ): Promise<DocumentProcessingResult> {
    const startTime = Date.now();
    const documentId = uuidv4();

    // Use LangChain text splitter
    const chunks = await this.chunkText(content, options);
    const timestamp = new Date().toISOString();

    const documents = chunks.map(
      (chunk, index) =>
        new Document({
          pageContent: chunk.pageContent,
          metadata: {
            notebook_id: notebookId,
            document_id: documentId,
            document_name:
              options.documentName ||
              `Text Document ${new Date().toLocaleDateString()}`,
            document_type: "text",
            user_id: userId,
            chunk_index: index,
            total_chunks: chunks.length,
            upload_timestamp: timestamp,
            source: options.source || "text_input",
          } as DocumentMetadata,
        })
    );

    return {
      documents,
      documentId,
      totalChunks: chunks.length,
      processingTime: Date.now() - startTime,
    };
  }

  public static async processPDFDocumentsWithPageBoundaries(
    pdfDocuments: Document[],
    notebookId: string,
    fileName: string,
    userId?: string,
    options: ChunkingOptions = {}
  ): Promise<DocumentProcessingResult> {
    const startTime = Date.now();
    const documentId = uuidv4();
    const timestamp = new Date().toISOString();

    const splitter = this.createTextSplitter(options);

    const allChunks: Document[] = [];
    let chunkIndex = 0;

    // Process each page separately to maintain page boundaries
    for (let pageIndex = 0; pageIndex < pdfDocuments.length; pageIndex++) {
      const pageDoc = pdfDocuments[pageIndex];
      const pageChunks = await splitter.splitText(pageDoc.pageContent);

      for (const chunk of pageChunks) {
        allChunks.push(
          new Document({
            pageContent: chunk,
            metadata: {
              notebook_id: notebookId,
              document_id: documentId,
              document_name: fileName,
              document_type: "pdf",
              user_id: userId,
              chunk_index: chunkIndex,
              total_chunks: 0, // Will be updated after processing all pages
              page_number: pageIndex + 1,
              total_pages: pdfDocuments.length,
              upload_timestamp: timestamp,
              source: "pdf_upload",
              // Preserve original PDF metadata
              ...pageDoc.metadata,
            } as DocumentMetadata,
          })
        );
        chunkIndex++;
      }
    }

    // Update total_chunks for all documents
    allChunks.forEach((doc) => {
      (doc.metadata as DocumentMetadata).total_chunks = allChunks.length;
    });

    return {
      documents: allChunks,
      documentId,
      totalChunks: allChunks.length,
      processingTime: Date.now() - startTime,
    };
  }

  public static async processCSVDocument(
    csvDocs: Document[],
    notebookId: string,
    fileName: string,
    userId?: string,
    options: ChunkingOptions = {}
  ): Promise<DocumentProcessingResult> {
    const startTime = Date.now();
    const documentId = uuidv4();
    const timestamp = new Date().toISOString();

    // Now chunk each document's content using your existing chunking logic
    const splitter = this.createTextSplitter({
      chunkSize: options.chunkSize || 2000,
      overlap: options.overlap || 200,
      preserveFormatting: options.preserveFormatting ?? true,
    });

    const allChunks: Document[] = [];
    let chunkIndex = 0;

    for (const doc of csvDocs) {
      const chunks = await splitter.splitText(doc.pageContent);

      for (const chunk of chunks) {
        allChunks.push(
          new Document({
            pageContent: chunk,
            metadata: {
              notebook_id: notebookId,
              document_id: documentId,
              document_name: fileName,
              document_type: "csv",
              user_id: userId,
              chunk_index: chunkIndex,
              total_chunks: 0, // Will update later
              upload_timestamp: timestamp,
              source: "csv_upload",
              ...doc.metadata, // Preserve CSVLoader's metadata
            },
          })
        );
        chunkIndex++;
      }
    }

    // Update total_chunks for all docs
    allChunks.forEach((doc) => {
      (doc.metadata as DocumentMetadata).total_chunks = allChunks.length;
    });

    return {
      documents: allChunks,
      documentId,
      totalChunks: allChunks.length,
      processingTime: Date.now() - startTime,
    };
  }
}
