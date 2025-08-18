import { type NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      // Handle file uploads (PDF, CSV)
      const formData = await request.formData();
      const file = formData.get("file") as File;
      let sessionId = formData.get("sessionId") as string;
      if (!sessionId) {
        sessionId = uuidv4();
      }

      if (!file) {
        return NextResponse.json(
          { error: "No file provided" },
          { status: 400 }
        );
      }

      // Validate file type
      const allowedTypes = [
        "application/pdf",
        "text/csv",
        "application/vnd.ms-excel",
      ];
      if (!allowedTypes.includes(file.type)) {
        return NextResponse.json(
          { error: "Invalid file type. Only PDF and CSV files are allowed." },
          { status: 400 }
        );
      }

      return NextResponse.json({
        message: "Document accepted successfully",
        type: "document",
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        sessionId: sessionId, // Return sessionId to client
      });
    } else if (contentType.includes("application/json")) {
      // Handle text and link inputs
      const body = await request.json();
      const { type, content, sessionId: providedSessionId } = body;
      let sessionId = providedSessionId;
      if (!sessionId) {
        sessionId = uuidv4();
      }

      if (type === "text") {
        if (!content || typeof content !== "string") {
          return NextResponse.json(
            { error: "Text content is required" },
            { status: 400 }
          );
        }

        return NextResponse.json({
          message: "Text accepted successfully",
          type: "text",
          contentLength: content.length,
          sessionId: sessionId, // Return sessionId to client
        });
      } else if (type === "url") {
        if (!content || typeof content !== "string") {
          return NextResponse.json(
            { error: "URL is required" },
            { status: 400 }
          );
        }

        // Basic URL validation
        try {
          new URL(content);
        } catch {
          return NextResponse.json(
            { error: "Invalid URL format" },
            { status: 400 }
          );
        }

        return NextResponse.json({
          message: "Link accepted successfully",
          type: "url",
          url: content,
          sessionId: sessionId, // Return sessionId to client
        });
      } else {
        return NextResponse.json(
          { error: 'Invalid type. Must be "text" or "url"' },
          { status: 400 }
        );
      }
    } else {
      return NextResponse.json(
        { error: "Invalid content type" },
        { status: 400 }
      );
    }
  } catch (error) {
    console.error("API Error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
