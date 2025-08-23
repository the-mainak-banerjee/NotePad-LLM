import VectorDBManager from "@/lib/vector-db/client";
import { DocumentProcessor } from "@/lib/vector-db/document-processor";
import { DocumentProcessingError, VectorDBError } from "@/lib/vector-db/errors";
import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { CSVLoader } from "@langchain/community/document_loaders/fs/csv";
import { CheerioWebBaseLoader } from "@langchain/community/document_loaders/web/cheerio";

const vectorDB = VectorDBManager.getInstance();
interface UploadResponse {
  success: boolean;
  message: string;
  data?: {
    type: string;
    fileName?: string;
    fileType?: string;
    fileSize?: number;
    url?: string;
    contentLength?: number;
    notebookId: string;
    documentId: string;
    chunksCreated: number;
    processingTime: number;
  };
  error?: string;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    await vectorDB.initialize();
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      return await handleFileUpload(request);
    } else if (contentType.includes("application/json")) {
      return await handleJSONInput(request);
    } else {
      return NextResponse.json(
        {
          success: false,
          error:
            "Invalid content type. Expected multipart/form-data or application/json",
        } as UploadResponse,
        { status: 400 }
      );
    }
  } catch (error) {
    console.error("Error in /api/sources:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

async function handleFileUpload(request: NextRequest): Promise<NextResponse> {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;
    const notebookId = (formData.get("notebookId") as string) || uuidv4();
    const userId = formData.get("userId") as string;

    // Validation
    if (!file) {
      return NextResponse.json(
        {
          success: false,
          error: "No file provided",
        } as UploadResponse,
        { status: 400 }
      );
    }

    if (!notebookId) {
      return NextResponse.json(
        {
          success: false,
          error: "notebookId is required",
        } as UploadResponse,
        { status: 400 }
      );
    }

    // Validate file type
    const allowedTypes = [
      "application/pdf",
      "text/csv",
      "application/vnd.ms-excel",
      "text/plain",
    ];

    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid file type. Supported types: PDF, CSV, TXT",
        } as UploadResponse,
        { status: 400 }
      );
    }

    // Validate file size (10MB limit)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      return NextResponse.json(
        {
          success: false,
          error: "File size exceeds 10MB limit",
        } as UploadResponse,
        { status: 400 }
      );
    }

    let result;

    try {
      if (file.type === "application/pdf") {
        const blob = new Blob([file], { type: file.type });
        const loader = new PDFLoader(blob);
        const pdfDocs = await loader.load();

        result = await DocumentProcessor.processPDFDocumentsWithPageBoundaries(
          pdfDocs,
          notebookId,
          file.name,
          userId,
          {
            chunkSize: 1500, // Larger chunks for PDFs
            overlap: 300,
          }
        );
      } else if (
        file.type === "text/csv" ||
        file.type === "application/vnd.ms-excel"
      ) {
        const blob = new Blob([file], { type: "text/csv" });

        const loader = new CSVLoader(blob, {
          separator: ",",
        });

        const csvDocs = await loader.load();
        result = await DocumentProcessor.processCSVDocument(
          csvDocs,
          notebookId,
          file.name,
          userId,
          {
            chunkSize: 2000, // Larger chunks for structured data
            overlap: 200,
            preserveFormatting: true,
          }
        );
      } else if (file.type === "text/plain") {
        const text = await file.text();
        result = await DocumentProcessor.processTextDocument(
          text,
          notebookId,
          userId,
          {
            documentName: file.name,
            source: "txt_upload",
            chunkSize: 1000,
            overlap: 200,
          }
        );
      }

      if (!result) {
        throw new DocumentProcessingError("Failed to process document");
      }

      // Add to vector database
      await vectorDB.addDocuments(result.documents);

      return NextResponse.json({
        success: true,
        message: "File uploaded and processed successfully",
        data: {
          type: "file",
          fileName: file.name,
          fileType: file.type,
          fileSize: file.size,
          notebookId,
          documentId: result.documentId,
          chunksCreated: result.totalChunks,
          processingTime: result.processingTime,
        },
      } as UploadResponse);
    } catch (processingError) {
      throw new DocumentProcessingError(
        `Failed to process ${file.type} file: ${
          typeof processingError === "object" &&
          processingError !== null &&
          "message" in processingError
            ? (processingError as { message?: string }).message
            : String(processingError)
        }`,
        undefined,
        processingError instanceof Error ? processingError : undefined
      );
    }
  } catch (error) {
    if (error instanceof DocumentProcessingError) {
      throw error;
    }
    throw new VectorDBError(
      "File upload failed",
      "UPLOAD_ERROR",
      error instanceof Error ? error : undefined
    );
  }
}

async function handleJSONInput(request: NextRequest): Promise<NextResponse> {
  try {
    const body = await request.json();
    const { type, content, notebookId: notebookIdFromBody, userId } = body;

    const notebookId = notebookIdFromBody || uuidv4();

    // Validation
    if (!notebookId) {
      return NextResponse.json(
        {
          success: false,
          error: "notebookId is required",
        } as UploadResponse,
        { status: 400 }
      );
    }

    if (!content || typeof content !== "string") {
      return NextResponse.json(
        {
          success: false,
          error: "content is required and must be a string",
        } as UploadResponse,
        { status: 400 }
      );
    }

    let result;

    if (type === "text") {
      if (content.length > 100000) {
        // 100KB text limit
        return NextResponse.json(
          {
            success: false,
            error: "Text content exceeds 100KB limit",
          } as UploadResponse,
          { status: 400 }
        );
      }

      result = await DocumentProcessor.processTextDocument(
        content,
        notebookId,
        userId,
        {
          documentName: `Text Input ${new Date().toLocaleDateString()}`,
          source: "text_input",
        }
      );

      await vectorDB.addDocuments(result.documents);

      return NextResponse.json({
        success: true,
        message: "Text processed successfully",
        data: {
          type: "text",
          contentLength: content.length,
          notebookId,
          documentId: result.documentId,
          chunksCreated: result.totalChunks,
          processingTime: result.processingTime,
        },
      } as UploadResponse);
    } else if (type === "url") {
      try {
        new URL(content);
      } catch (error) {
        return NextResponse.json(
          {
            success: false,
            error: "Invalid URL format",
          } as UploadResponse,
          { status: 400 }
        );
      }

      try {
        // Load the webpage content
        const loader = new CheerioWebBaseLoader(content, {
          selector: "body",
          // You can customize these selectors based on what content you want
          // selector: "main, article, .content, body", // Common content selectors
        });

        const docs = await loader.load();

        if (!docs || docs.length === 0) {
          return NextResponse.json(
            {
              success: false,
              error: "No content could be extracted from the URL",
            } as UploadResponse,
            { status: 400 }
          );
        }

        // Extract page title and other metadata
        const pageContent = docs[0].pageContent;
        const pageTitle =
          extractPageTitle(pageContent) || new URL(content).hostname;

        // Process the webpage content using your DocumentProcessor
        result = await DocumentProcessor.processTextDocument(
          pageContent,
          notebookId,
          userId,
          {
            documentName: pageTitle,
            source: content, // Use the URL as the source
            chunkSize: 1000,
            overlap: 200,
            preserveFormatting: true,
          }
        );

        // Add web-specific metadata to each document
        const enhancedDocuments = result.documents.map((doc) => ({
          ...doc,
          metadata: {
            ...doc.metadata,
            url: content,
            domain: new URL(content).hostname,
            path: new URL(content).pathname,
            page_title: pageTitle,
            scraped_at: new Date().toISOString(),
            content_type: "webpage",
          },
        }));

        // Store in vector database
        await vectorDB.addDocuments(enhancedDocuments);

        return NextResponse.json({
          success: true,
          message: "URL processed successfully",
          data: {
            type: "url",
            url: content,
            pageTitle: pageTitle,
            contentLength: pageContent.length,
            notebookId,
            documentId: result.documentId,
            chunksCreated: result.totalChunks,
            processingTime: result.processingTime,
          },
        } as UploadResponse);
      } catch (scrapeError) {
        console.error("Error scraping URL:", scrapeError);

        return NextResponse.json(
          {
            success: false,
            error:
              "Failed to scrape the URL. The page might be inaccessible or require authentication.",
          } as UploadResponse,
          { status: 400 }
        );
      }
    } else {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid type. Must be "text" or "url"',
        } as UploadResponse,
        { status: 400 }
      );
    }
  } catch (error) {
    if (error instanceof DocumentProcessingError) {
      throw error;
    }
    throw new VectorDBError(
      "File upload failed",
      "UPLOAD_ERROR",
      error instanceof Error ? error : undefined
    );
  }
}

function extractPageTitle(content: string): string | null {
  // Try to find a title in the first few lines
  const lines = content
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  // Look for the first substantial line that could be a title
  for (const line of lines.slice(0, 10)) {
    if (
      line.length > 10 &&
      line.length < 200 &&
      !line.includes("Cookie") &&
      !line.includes("JavaScript")
    ) {
      return line;
    }
  }

  return null;
}
