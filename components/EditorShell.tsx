"use client";

import { useState } from "react";
import { useEditorStore } from "@/lib/store/editorStore";
import { CompanyForm } from "@/components/generator/CompanyForm";
import { Canvas } from "@/components/editor/Canvas";
import { LayersPanel } from "@/components/layers/LayersPanel";
import { PropertiesPanel } from "@/components/properties/PropertiesPanel";
import { Toolbar } from "@/components/Toolbar";
import { VariationsModal } from "@/components/VariationsModal";
import { SavedDesignsModal } from "@/components/SavedDesignsModal";
import { SaveDesignModal } from "@/components/SaveDesignModal";
import { StockImagePickerModal } from "@/components/StockImagePickerModal";
import { DesignDocument } from "@/lib/validation/schema";
import { StyleKey } from "@/lib/design/styles";
import { SAMPLE_PROMPTS } from "@/types/company";
import { buildPdf } from "@/lib/export/pdfExport";
import { downloadBlob, downloadDesignJson, parseDesignJson, DesignJsonError } from "@/lib/export/jsonExport";
import { saveDesign } from "@/lib/storage/savedDesigns";
import { SavedDesign } from "@/lib/storage/savedDesigns";

interface GenerateResponse {
  provider: string;
  documents: DesignDocument[];
}

export function EditorShell() {
  const company = useEditorStore((s) => s.company);
  const setCompany = useEditorStore((s) => s.setCompany);
  const design = useEditorStore((s) => s.design);
  const isDirty = useEditorStore((s) => s.isDirty);
  const provider = useEditorStore((s) => s.provider);
  const loadDesign = useEditorStore((s) => s.loadDesign);
  const reset = useEditorStore((s) => s.reset);
  const coverPhotoChoice = useEditorStore((s) => s.coverPhotoChoice);

  // Start on a photo cover: photos are the point of the tool, and the first
  // sample prompt asks for none.
  const [prompt, setPrompt] = useState(SAMPLE_PROMPTS.find((p) => p.label === "Photo Focused")?.prompt ?? "");
  const [styleOverride, setStyleOverride] = useState<StyleKey | "auto">("auto");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [variationDocs, setVariationDocs] = useState<DesignDocument[] | null>(null);
  const [showSaved, setShowSaved] = useState(false);
  const [showSaveAs, setShowSaveAs] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestLayout(variationCount: number): Promise<GenerateResponse> {
    const res = await fetch("/api/generate-layout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pageType: "cover",
        company,
        prompt,
        style: styleOverride === "auto" ? undefined : styleOverride,
        variationCount,
        coverPhoto: coverPhotoChoice === "none" ? null : coverPhotoChoice,
        noPhoto: coverPhotoChoice === "none"
      })
    });
    if (!res.ok) throw new Error(`Generation request failed (${res.status})`);
    return res.json();
  }

  async function handleGenerate() {
    setError(null);
    setIsGenerating(true);
    try {
      const { documents, provider: usedProvider } = await requestLayout(1);
      loadDesign(documents[0], usedProvider);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleGenerateVariations() {
    setError(null);
    setIsGenerating(true);
    try {
      const { documents, provider: usedProvider } = await requestLayout(3);
      useEditorStore.setState({ provider: usedProvider });
      setVariationDocs(documents);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsGenerating(false);
    }
  }

  function handleRegenerate() {
    if (isDirty) {
      const ok = window.confirm(
        "Regenerating will replace your current manual edits with a new AI layout. Continue?"
      );
      if (!ok) return;
    }
    handleGenerate();
  }

  function handleNew() {
    if (design && isDirty) {
      const ok = window.confirm("Start a new design? Unsaved edits to the current cover will be lost.");
      if (!ok) return;
    }
    reset();
  }

  async function handleExportPdf() {
    if (!design) return;
    setIsExportingPdf(true);
    try {
      const bytes = await buildPdf(design);
      downloadBlob(bytes, `${company.companyName.replace(/\s+/g, "-").toLowerCase()}-cover.pdf`, "application/pdf");
    } catch (err) {
      setError(`PDF export failed: ${(err as Error).message}`);
    } finally {
      setIsExportingPdf(false);
    }
  }

  function handleExportJson() {
    if (!design) return;
    downloadDesignJson(design, `${company.companyName.replace(/\s+/g, "-").toLowerCase()}-cover-design.json`);
  }

  async function handleImportJson(file: File) {
    setError(null);
    try {
      const text = await file.text();
      const doc = parseDesignJson(text);
      loadDesign(doc, "imported");
    } catch (err) {
      setError(err instanceof DesignJsonError ? err.message : "Failed to import design JSON.");
    }
  }

  function handleSaveConfirmed(name: string) {
    if (!design) return;
    saveDesign(name, company, design);
    setShowSaveAs(false);
  }

  function handleLoadSaved(saved: SavedDesign) {
    setCompany(saved.company);
    loadDesign(saved.design, "saved");
    setShowSaved(false);
  }

  return (
    <div className="flex h-screen flex-col">
      <Toolbar
        onNew={handleNew}
        onRegenerate={handleRegenerate}
        onExportPdf={handleExportPdf}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onOpenSaved={() => setShowSaved(true)}
        onSave={() => setShowSaveAs(true)}
        isExportingPdf={isExportingPdf}
        hasDesign={!!design}
      />

      {error && (
        <div className="flex items-center justify-between bg-red-50 px-4 py-1.5 text-xs text-red-700">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-semibold">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <aside className="w-64 shrink-0 border-r border-gray-200 bg-white">
          <CompanyForm
            prompt={prompt}
            onPromptChange={setPrompt}
            styleOverride={styleOverride}
            onStyleOverrideChange={setStyleOverride}
            onGenerate={handleGenerate}
            onGenerateVariations={handleGenerateVariations}
            isGenerating={isGenerating}
          />
        </aside>

        {design ? (
          <>
            <div className="w-48 shrink-0 border-r border-gray-200 bg-white">
              <LayersPanel design={design} />
            </div>
            <main className="min-w-0 flex-1 bg-gray-100">
              <Canvas design={design} />
            </main>
            <aside className="w-72 shrink-0 border-l border-gray-200 bg-white">
              <PropertiesPanel design={design} />
            </aside>
          </>
        ) : (
          <main className="flex flex-1 items-center justify-center bg-gray-100">
            <div className="max-w-sm rounded-lg border border-dashed border-gray-300 bg-white p-8 text-center">
              <h3 className="mb-2 text-sm font-semibold text-gray-700">No cover yet</h3>
              <p className="mb-4 text-xs text-gray-500">
                Fill in company info on the left, describe how you want the cover to look, then click{" "}
                <strong>Generate Cover with AI</strong>.
              </p>
            </div>
          </main>
        )}
      </div>

      <footer className="flex h-6 items-center justify-between border-t border-gray-200 bg-white px-3 text-[10px] text-gray-400">
        <span>{design ? `${design.page.width}×${design.page.height}px (US Letter @ 96dpi)` : ""}</span>
        <span>{provider ? `Layout provider: ${provider}` : ""}</span>
      </footer>

      {variationDocs && (
        <VariationsModal
          docs={variationDocs}
          onClose={() => setVariationDocs(null)}
          onPick={(doc) => {
            loadDesign(doc, provider);
            setVariationDocs(null);
          }}
        />
      )}

      {showSaved && <SavedDesignsModal onLoad={handleLoadSaved} onClose={() => setShowSaved(false)} />}

      {showSaveAs && design && (
        <SaveDesignModal
          defaultName={`${company.companyName} – ${company.planYear} Cover`}
          onSave={handleSaveConfirmed}
          onClose={() => setShowSaveAs(false)}
        />
      )}

      <StockImagePickerModal />
    </div>
  );
}
