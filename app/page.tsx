"use client";

import { useState } from "react";
import { SourcesPanel } from "@/components/sources-panel";
import { ChatPanel } from "@/components/chat-panel";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, MessageCircle } from "lucide-react";

export default function Home() {
  const [activeTab, setActiveTab] = useState("sources");
  const [notebookId, setNotebookId] = useState<string | null>(null);

  return (
    <div className="h-screen bg-background flex flex-col pb-4">
      <div>
        <h1 className="text-2xl font-bold p-4">NotePad LLM</h1>
      </div>
      {/* Mobile Tabs Header (hidden on desktop) */}
      <div className="md:hidden border-b border-border px-4 py-2">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="sources" className="flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Sources
            </TabsTrigger>
            <TabsTrigger value="chat" className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4" />
              Chat
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Panels */}
      <div className="flex-1 flex flex-col md:flex-row px-4 gap-4">
        {/* Sources Panel */}
        <div
          className={`mt-2 md:mt-0 md:w-1/3 border border-border rounded-md ${
            activeTab === "sources" ? "block" : "hidden md:block"
          }`}
        >
          <SourcesPanel
            notebookId={notebookId}
            onNotebookIdChange={setNotebookId}
          />
        </div>

        {/* Chat Panel */}
        <div
          className={`mt-2 md:mt-0 flex-1 h-full border border-border rounded-md ${
            activeTab === "chat" ? "block" : "hidden md:block"
          }`}
        >
          <ChatPanel notebookId={notebookId} />
        </div>
      </div>
    </div>
  );
}
