/* eslint-disable @typescript-eslint/no-explicit-any */
import VectorDBManager from "@/lib/vector-db/client";
import { QueryError } from "@/lib/vector-db/errors";
import { SearchResult } from "@/lib/vector-db/types";
import { NextRequest, NextResponse } from "next/server";
const vectorDB = VectorDBManager.getInstance();
import OpenAI from "openai";

interface ConversationMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface OpenAIChatCompletionRequest {
  model: string;
  messages: ConversationMessage[];
  temperature: number;
  max_tokens: number;
}

const openai = new OpenAI();

let isInitialized = false;
async function ensureInitialized() {
  if (!isInitialized) {
    await vectorDB.initialize();
    isInitialized = true;
  }
}

interface ChatResponse {
  success: boolean;
  data?: {
    answer: string;
    sources: SearchResult[];
    tokensUsed: number;
    processingTime: number;
    notebookId: string;
  };
  error?: string;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const { message, conversationHistory, notebookId } = await request.json();
    await ensureInitialized();

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        {
          success: false,
          error: "Message is required and must be a string",
        } as ChatResponse,
        { status: 400 }
      );
    }

    if (!notebookId) {
      return NextResponse.json(
        {
          success: false,
          error: "notebookId is required",
        } as ChatResponse,
        { status: 400 }
      );
    }

    const startTime = Date.now();

    try {
      const searchResults = await vectorDB.queryNotebook(notebookId, message, {
        limit: 5,
      });

      if (searchResults.length === 0) {
        return NextResponse.json({
          success: true,
          data: {
            answer:
              "I couldn't find any relevant information in your notebook to answer this question. Please make sure you've uploaded documents related to your query.",
            sources: [],
            tokensUsed: 0,
            processingTime: Date.now() - startTime,
            notebookId,
          },
        } as ChatResponse);
      }

      const sources: SearchResult[] = searchResults.map((doc, index) => ({
        content: doc.pageContent,
        score: 0.8 - index * 0.1, // Approximate relevance score
        metadata: doc.metadata as any,
        documentName: doc.metadata.document_name as string,
        pageNumber: doc.metadata.page_number as number,
        chunkIndex: doc.metadata.chunk_index as number,
      }));

      const completion = await openai.chat.completions.create({
        model: "gpt-4",
        messages: [
          {
            role: "system",
            content: buildSystemPrompt(),
          },
          ...conversationHistory.map(
            (msg: ConversationMessage): ConversationMessage => ({
              role: msg.role,
              content: msg.content,
            })
          ),
          {
            role: "user",
            content: buildUserPrompt(message, JSON.stringify(searchResults)),
          },
        ],
        temperature: 0.7,
        max_tokens: 1000,
      } as OpenAIChatCompletionRequest);

      const answer =
        completion.choices[0]?.message?.content ||
        "I couldn't generate a response.";
      const tokensUsed = completion.usage?.total_tokens || 0;

      return NextResponse.json({
        success: true,
        data: {
          answer,
          sources,
          tokensUsed,
          processingTime: Date.now() - startTime,
          notebookId,
        },
      } as ChatResponse);
    } catch (queryError) {
      throw new QueryError(
        "Failed to query notebook or generate response",
        notebookId,
        message,
        queryError as Error
      );
    }
  } catch (error) {
    console.error("Chat API Error:", error);

    let errorMessage = "Internal server error";
    let statusCode = 500;

    if (error instanceof QueryError) {
      errorMessage = `Query Error: ${error.message}`;
      statusCode = 500;
    }

    return NextResponse.json(
      {
        success: false,
        error: errorMessage,
      } as ChatResponse,
      { status: statusCode }
    );
  }
}

function buildSystemPrompt(): string {
  return `You are an AI assistant that answers questions based on the provided context from the user's notebook documents. 

IMPORTANT RULES:
1. Only answer based on the provided context. Do not use external knowledge.
2. If the context doesn't contain enough information to answer the question, clearly state this.
3. Always cite which document or source your answer comes from when possible.
4. Be precise and factual.
5. If asked about something not in the context, politely explain that the information isn't available in the uploaded documents.
6. When referencing sources, include the document name and page number if available.
7. Provide clear, helpful answers while staying within the bounds of the provided context.`;
}

function buildUserPrompt(message: string, context: string): string {
  return `Context from notebook documents:
            ${context}

            User question: ${message}

            Please answer the question based only on the provided context.Include source references where appropriate.`;
}
