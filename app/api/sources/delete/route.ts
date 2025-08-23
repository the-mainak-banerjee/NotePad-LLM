import VectorDBManager from "@/lib/vector-db/client";
import { NextResponse } from "next/server";

const vectorDB = VectorDBManager.getInstance();

let isInitialized = false;
async function ensureInitialized() {
  if (!isInitialized) {
    await vectorDB.initialize();
    isInitialized = true;
  }
}

export async function DELETE(req: Request) {
  const { documentId, notebookId } = await req.json();
  if (!documentId || !notebookId) {
    return NextResponse.json(
      {
        success: false,
        error: "Missing documentId or notebookId",
      },
      { status: 400 }
    );
  }

  try {
    ensureInitialized();
    await vectorDB.deleteDocument(notebookId, documentId);
    return NextResponse.json(
      {
        success: true,
        message: "Document deleted successfully",
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: "Failed to delete document: " + (error as Error).message,
      },
      { status: 500 }
    );
  }
}
