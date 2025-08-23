"use client";

import type React from "react";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Upload, FileText, Link, Type, Loader2, X } from "lucide-react";
import axios from "axios";

interface Source {
  id: string;
  name: string;
  type: "file" | "url" | "text";
  status: "processing" | "ready" | "error";
  documentId?: string; // Added to track the actual document ID from the backend
}

interface SourcesPanelProps {
  notebookId: string | null;
  onNotebookIdChange: (notebookId: string) => void;
}

export function SourcesPanel({
  notebookId,
  onNotebookIdChange,
}: SourcesPanelProps) {
  const [sources, setSources] = useState<Source[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSourceUploading, setIsSourceUploading] = useState(false);

  const addSource = async (
    name: string,
    type: "file" | "url" | "text",
    data?: File | string
  ) => {
    setIsSourceUploading(true);
    const newSource: Source = {
      id: Date.now().toString(),
      name,
      type,
      status: "processing",
    };
    setSources((prev) => [...prev, newSource]);
    setIsDialogOpen(false);

    try {
      let response;
      if (type === "file" && data) {
        // Handle file upload
        const formData = new FormData();
        formData.append("file", data);
        if (notebookId) {
          formData.append("notebookId", notebookId);
        }
        response = await axios.post("/api/sources", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      } else {
        // Handle text and URL
        response = await axios.post(
          "/api/sources",
          {
            type,
            content: data,
            notebookId: notebookId,
          },
          {
            headers: { "Content-Type": "application/json" },
          }
        );
      }

      if (!notebookId && response.data.data.notebookId) {
        onNotebookIdChange(response.data.data.notebookId);
      }

      // Update source status to ready
      setSources((prev) =>
        prev.map((source) =>
          source.id === newSource.id
            ? {
                ...source,
                status: "ready",
                documentId: response.data.data.documentId,
              }
            : source
        )
      );
    } catch (error) {
      console.error("[v0] API Error:", error);
      // Update source status to error
      setSources((prev) =>
        prev.map((source) =>
          source.id === newSource.id ? { ...source, status: "error" } : source
        )
      );
      setIsDialogOpen(false);
    } finally {
      setIsSourceUploading(false);
    }
  };

  const removeSource = async (id: string, documentId?: string) => {
    console.log("first");
    try {
      if (documentId) {
        const source = sources.find((s) => s.documentId === documentId);
        if (!source) return;
        await axios.delete("/api/sources/delete", {
          data: {
            documentId: documentId,
            notebookId,
          },
        });
      }
      setSources((prev) => prev.filter((source) => source.id !== id));
    } catch (error) {
      console.error("[v0] API Error:", error);
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      Array.from(files).forEach((file) => {
        addSource(file.name, "file", file);
      });
    }
  };

  const handleUrlSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const url = formData.get("url") as string;
    if (url) {
      addSource(url, "url", url);
    }
  };

  const handleTextSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const text = formData.get("text") as string;
    if (text) {
      addSource(`Text (${text.slice(0, 30)}...)`, "text", text);
    }
  };

  return (
    <div className="flex flex-col h-full p-4">
      <div className="mb-6">
        <h2 className="text-xl font-semibold mb-4">Sources</h2>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button
              className="w-full bg-transparent"
              variant="outline"
              disabled={isSourceUploading}
            >
              <Upload className="w-4 h-4 mr-2" />
              Upload Source
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Add Source</DialogTitle>
            </DialogHeader>

            <Tabs defaultValue="files" className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="files">
                  <FileText className="w-4 h-4 mr-1" />
                  Files
                </TabsTrigger>
                <TabsTrigger value="url">
                  <Link className="w-4 h-4 mr-1" />
                  URL
                </TabsTrigger>
                <TabsTrigger value="text">
                  <Type className="w-4 h-4 mr-1" />
                  Text
                </TabsTrigger>
              </TabsList>

              <TabsContent value="files" className="space-y-4">
                <div>
                  <Label htmlFor="file-upload">Upload PDF or Excel files</Label>
                  <Input
                    id="file-upload"
                    type="file"
                    accept=".pdf,.xlsx,.xls,.csv"
                    multiple
                    onChange={handleFileUpload}
                    className="mt-2"
                  />
                </div>
              </TabsContent>

              <TabsContent value="url" className="space-y-4">
                <form onSubmit={handleUrlSubmit} className="space-y-4">
                  <div>
                    <Label htmlFor="url-input">Website URL</Label>
                    <Input
                      id="url-input"
                      name="url"
                      type="url"
                      placeholder="https://example.com"
                      className="mt-2"
                      required
                    />
                  </div>
                  <Button type="submit" className="w-full">
                    Add URL
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="text" className="space-y-4">
                <form onSubmit={handleTextSubmit} className="space-y-4">
                  <div>
                    <Label htmlFor="text-input">Paste your text</Label>
                    <Textarea
                      id="text-input"
                      name="text"
                      placeholder="Paste your text content here..."
                      className="mt-2 min-h-[100px] max-h-[200px]"
                      required
                    />
                  </div>
                  <Button type="submit" className="w-full">
                    Add Text
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>
      </div>

      {/* Sources List */}
      <ScrollArea className="flex-1 max-h-[calc(100vh-200px)]">
        <div className="grid grid-cols-1 gap-2 pr-4">
          {sources.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center text-muted-foreground py-8 min-h-[calc(100vh-300px)]">
              <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p>Saved sources will appear here</p>
              <p className="text-sm">
                Click Upload Source above to add PDFs, websites, text, or csv
                files.
              </p>
            </div>
          ) : (
            sources.map((source) => (
              <Card
                key={source.id}
                className={`relative w-full py-2 ${
                  source.status === "error"
                    ? "border-red-500 bg-red-50 dark:bg-red-950/20"
                    : ""
                }`}
              >
                <CardContent className="p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2 flex-1 min-w-0">
                      {source.type === "file" && (
                        <FileText
                          className={`w-4 h-4 flex-shrink-0 ${
                            source.status === "error"
                              ? "text-red-500"
                              : "text-blue-500"
                          }`}
                        />
                      )}
                      {source.type === "url" && (
                        <Link
                          className={`w-4 h-4 flex-shrink-0 ${
                            source.status === "error"
                              ? "text-red-500"
                              : "text-green-500"
                          }`}
                        />
                      )}
                      {source.type === "text" && (
                        <Type
                          className={`w-4 h-4 flex-shrink-0 ${
                            source.status === "error"
                              ? "text-red-500"
                              : "text-purple-500"
                          }`}
                        />
                      )}

                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-sm font-medium truncate ${
                            source.status === "error"
                              ? "text-red-700 dark:text-red-300"
                              : ""
                          }`}
                        >
                          {source.name}
                        </p>
                        <div className="flex items-center space-x-2 mt-1">
                          {source.status === "processing" ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin text-orange-500" />
                              <span className="text-xs text-orange-500">
                                Processing...
                              </span>
                            </>
                          ) : source.status === "error" ? (
                            <>
                              <X className="w-3 h-3 text-red-500" />
                              <span className="text-xs text-red-500 font-medium">
                                Failed to process
                              </span>
                            </>
                          ) : (
                            <span className="text-xs text-green-500">
                              Ready
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeSource(source.id, source.documentId)}
                      className="h-6 w-6 p-0 hover:bg-destructive hover:text-destructive-foreground flex-shrink-0"
                      disabled={
                        source.status === "processing" || isSourceUploading
                      }
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
