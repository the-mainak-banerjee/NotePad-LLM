"use client";

import type React from "react";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send, Bot, User, Loader2, UploadCloud } from "lucide-react";
import axios from "axios";
import MarkdownViewer from "./markdown-viewer";
import { cn } from "@/lib/utils";

interface Message {
  id: string;
  content: string;
  role: "user" | "assistant";
  timestamp: Date;
  sources?: Array<{
    source: string;
    type: string;
    score: number;
    metadata: { content_type: string; source: string };
  }>;
}

interface ChatPanelProps {
  notebookId: string | null;
}

export function ChatPanel({ notebookId }: ChatPanelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  console.log("notebookId on chat", notebookId);

  const scrollAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector(
        "[data-radix-scroll-area-viewport]"
      );
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    }
  }, [messages]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!input.trim() || isLoading) return;

    if (!notebookId) {
      const errorMessage: Message = {
        id: Date.now().toString(),
        content:
          "Please upload at least one source before starting a conversation.",
        role: "assistant",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
      return;
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      content: input,
      role: "user",
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    const currentInput = input;
    setInput("");
    setIsLoading(true);

    try {
      const conversationHistory = messages.map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

      const response = await axios.post("/api/chat", {
        message: currentInput,
        conversationHistory,
        notebookId: notebookId, // Include notebookId in chat request
      });

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: response.data.data.answer,
        role: "assistant",
        timestamp: new Date(),
        sources: response.data.data.sources,
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error) {
      console.error("Chat API error:", error);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        content:
          "Sorry, I encountered an error while processing your message. Please try again.",
        role: "assistant",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="border-b border-border p-4">
        <h2 className="text-xl font-semibold">Chat with your sources</h2>
        <p className="text-sm text-muted-foreground">
          {notebookId
            ? "Ask questions about your uploaded content"
            : "Upload sources to start chatting"}
        </p>
      </div>

      {/* Messages */}
      <ScrollArea
        ref={scrollAreaRef}
        className="flex-1 max-h-[calc(100vh-250px)] p-4"
      >
        <div className="space-y-4 pr-4">
          {notebookId ? (
            !!messages.length ? (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${
                    message.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <Card
                    className={cn(
                      "py-0",
                      message.role === "user"
                        ? "bg-primary text-primary-foreground max-w-[80%]"
                        : "bg-muted"
                    )}
                  >
                    <CardContent className="p-3">
                      <div className="flex items-start space-x-2">
                        {message.role === "assistant" && (
                          <Bot className="w-4 h-4 mt-0.5 flex-shrink-0" />
                        )}
                        {message.role === "user" && (
                          <User className="w-4 h-4 mt-0.5 flex-shrink-0" />
                        )}
                        <div className="flex-1">
                          {message.role === "user" ? (
                            <p>{message.content}</p>
                          ) : (
                            <MarkdownViewer
                              content={message.content}
                              className="max-w-full"
                            />
                          )}
                          {message.sources && message.sources.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-border/20">
                              <p className="text-xs text-muted-foreground mb-1">
                                Source used:
                              </p>
                              <div className="space-y-1">
                                <div className="text-xs bg-background/20 rounded px-2 py-1">
                                  <span className="font-medium">
                                    {message.sources[0].metadata.content_type}:
                                  </span>{" "}
                                  {message.sources[0].metadata.source}
                                  <span className="ml-2 opacity-70">
                                    (
                                    {Math.round(message.sources[0].score * 100)}
                                    % match)
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}
                          <p
                            className={`text-xs mt-1 ${
                              message.role === "user"
                                ? "text-primary-foreground/70"
                                : "text-muted-foreground"
                            }`}
                          >
                            {message.timestamp.toLocaleTimeString()}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              ))
            ) : (
              <p>Start Asking question related to the uploaded documents</p>
            )
          ) : (
            <div className="flex flex-col justify-center text-center text-muted-foreground py-8 h-[calc(100vh-300px)]">
              <UploadCloud className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p>No sources uploaded yet</p>
              <p className="text-sm">
                Click &quot;Upload Source&quot; to get started
              </p>
            </div>
          )}

          {isLoading && (
            <div className="flex justify-start">
              <Card className="bg-muted">
                <CardContent className="p-3">
                  <div className="flex items-center space-x-2">
                    <Bot className="w-4 h-4" />
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <p className="text-sm text-muted-foreground">Thinking...</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Input */}
      <div className="border-t border-border p-4">
        <form onSubmit={handleSubmit} className="flex space-x-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              notebookId
                ? "Ask a question about your sources..."
                : "Upload sources first..."
            }
            className="flex-1"
            disabled={isLoading || !notebookId}
          />
          <Button
            type="submit"
            disabled={!input.trim() || isLoading || !notebookId}
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
