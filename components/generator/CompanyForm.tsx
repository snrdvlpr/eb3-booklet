"use client";

import { useEffect, useRef, useState } from "react";
import { useEditorStore } from "@/lib/store/editorStore";
import { FONT_CHOICES, SAMPLE_COMPANIES, SAMPLE_PROMPTS } from "@/types/company";
import { STYLE_KEYS, STYLE_LABELS, StyleKey } from "@/lib/design/styles";
import { ImageryPanel } from "@/components/generator/ImageryPanel";
import { GENERAL_INDUSTRY_ID, INDUSTRIES } from "@/lib/design/industries";

interface Props {
  prompt: string;
  onPromptChange: (v: string) => void;
  styleOverride: StyleKey | "auto";
  onStyleOverrideChange: (v: StyleKey | "auto") => void;
  onGenerate: () => void;
  onGenerateVariations: () => void;
  isGenerating: boolean;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/** Natural pixel size of an image, read via a throwaway <img> load — used
 * to capture the logo's real aspect ratio at upload time so normalize.ts
 * can size its box from actual proportions instead of guessing. */
function readImageAspectRatio(dataUrl: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve(img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : undefined);
    };
    img.onerror = () => resolve(undefined);
    img.src = dataUrl;
  });
}

export function CompanyForm({
  prompt,
  onPromptChange,
  styleOverride,
  onStyleOverrideChange,
  onGenerate,
  onGenerateVariations,
  isGenerating
}: Props) {
  const company = useEditorStore((s) => s.company);
  const setCompany = useEditorStore((s) => s.setCompany);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const lightLogoInputRef = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState<string | null>(null);

  // Industry is guessed from the company name, unless this exact name's
  // industry was already set by hand or by a sample company.
  const industrySetFor = useRef(company.companyName);
  const [industryStatus, setIndustryStatus] = useState<"checking" | "guessed" | "unclear" | null>(null);

  useEffect(() => {
    const name = company.companyName.trim();
    if (!name || industrySetFor.current === company.companyName) return;
    let stale = false;
    setIndustryStatus("checking");
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/suggest-industry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ companyName: name })
        });
        if (!res.ok) throw new Error(String(res.status));
        const { industry } = (await res.json()) as { industry: string };
        if (stale) return;
        setCompany({ industry });
        setIndustryStatus(industry === GENERAL_INDUSTRY_ID ? "unclear" : "guessed");
      } catch {
        if (!stale) setIndustryStatus(null);
      }
    }, 700);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [company.companyName, setCompany]);

  const [isImproving, setIsImproving] = useState(false);
  const [suggestion, setSuggestion] = useState<{ prompt: string; source: string } | null>(null);
  const [improveError, setImproveError] = useState<string | null>(null);

  async function handleImprovePrompt() {
    setImproveError(null);
    setSuggestion(null);
    setIsImproving(true);
    try {
      const res = await fetch("/api/improve-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea: prompt, industry: company.industry })
      });
      if (!res.ok) throw new Error(String(res.status));
      setSuggestion(await res.json());
    } catch {
      setImproveError("Couldn't write a prompt just now. Please try again.");
    } finally {
      setIsImproving(false);
    }
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      setLogoError("Please upload an image file.");
      return;
    }
    setLogoError(null);
    const dataUrl = await fileToDataUrl(file);
    const logoAspectRatio = await readImageAspectRatio(dataUrl);
    // A light version made for the old logo would no longer match.
    setCompany({ logoUrl: dataUrl, logoAspectRatio, logoLightUrl: undefined });
  }

  async function handleLightLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      setLogoError("Please upload an image file.");
      return;
    }
    setLogoError(null);
    setCompany({ logoLightUrl: await fileToDataUrl(file) });
  }

  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto scrollbar-thin p-4 text-sm">
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
          Company Information
        </h2>
        <label className="mb-1 block text-xs font-medium text-gray-600">Company Name</label>
        <input
          className="mb-3 w-full rounded border border-gray-300 px-2 py-1.5 focus:border-blue-500 focus:outline-none"
          value={company.companyName}
          onChange={(e) => setCompany({ companyName: e.target.value })}
        />

        <label className="mb-1 block text-xs font-medium text-gray-600">Industry</label>
        <select
          className="w-full rounded border border-gray-300 px-2 py-1.5"
          value={company.industry ?? GENERAL_INDUSTRY_ID}
          onChange={(e) => {
            industrySetFor.current = company.companyName;
            setIndustryStatus(null);
            setCompany({ industry: e.target.value });
          }}
        >
          {INDUSTRIES.map((i) => (
            <option key={i.id} value={i.id}>
              {i.label}
            </option>
          ))}
        </select>
        <p className="mb-3 mt-1 min-h-[14px] text-[11px] text-gray-500">
          {industryStatus === "checking" && "Checking the company name…"}
          {industryStatus === "guessed" && "Guessed from the company name. Change it if it's wrong."}
          {industryStatus === "unclear" && "Couldn't tell from the name, so general workplace photos will be used."}
        </p>

        <label className="mb-1 block text-xs font-medium text-gray-600">Company Logo</label>
        <div className="mb-1 flex items-center gap-3">
          <div className="flex h-14 w-24 items-center justify-center rounded border border-dashed border-gray-300 bg-white p-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={company.logoUrl} alt="Company logo" className="max-h-full max-w-full object-contain" />
          </div>
          <button
            type="button"
            onClick={() => logoInputRef.current?.click()}
            className="rounded border border-gray-300 px-2.5 py-1.5 text-xs font-medium hover:bg-gray-50"
          >
            Upload Logo
          </button>
          <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
        </div>
        <div className="mb-1 mt-2 flex items-center gap-3">
          <div className="flex h-10 w-24 items-center justify-center rounded bg-slate-800 p-1">
            {company.logoLightUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={company.logoLightUrl} alt="Light logo" className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="text-[10px] text-slate-400">none</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => lightLogoInputRef.current?.click()}
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              {company.logoLightUrl ? "Replace white logo" : "Add white logo (optional)"}
            </button>
            {company.logoLightUrl && (
              <button
                type="button"
                onClick={() => setCompany({ logoLightUrl: undefined })}
                className="ml-2 text-xs text-gray-500 hover:underline"
              >
                Remove
              </button>
            )}
            <p className="text-[10px] leading-tight text-gray-500">Used on dark photos, without a white box.</p>
          </div>
          <input ref={lightLogoInputRef} type="file" accept="image/png,image/svg+xml,image/webp" className="hidden" onChange={handleLightLogoUpload} />
        </div>
        {logoError && <p className="mb-2 text-xs text-red-600">{logoError}</p>}

        <p className="mb-1 mt-2 text-[11px] text-gray-500">Try a sample company (fictional):</p>
        <div className="mb-1 flex flex-wrap gap-1.5">
          {SAMPLE_COMPANIES.map((s) => {
            const active = company.logoUrl === s.company.logoUrl;
            return (
              <button
                key={s.label}
                type="button"
                title={s.company.companyName}
                onClick={() => {
                  setLogoError(null);
                  industrySetFor.current = s.company.companyName;
                  setIndustryStatus(null);
                  setCompany({ ...s.company });
                }}
                className={`flex h-9 w-[72px] items-center justify-center rounded border bg-white p-1 ${
                  active ? "border-blue-500 ring-2 ring-blue-200" : "border-gray-200 hover:border-blue-300"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.company.logoUrl} alt={s.label} className="max-h-full max-w-full object-contain" />
              </button>
            );
          })}
        </div>

        <label className="mb-1 mt-3 block text-xs font-medium text-gray-600">Plan Year</label>
        <input
          className="w-full rounded border border-gray-300 px-2 py-1.5 focus:border-blue-500 focus:outline-none"
          value={company.planYear}
          onChange={(e) => setCompany({ planYear: e.target.value })}
        />
      </section>

      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Branding</h2>
        <div className="mb-3 flex gap-3">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-gray-600">Primary Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                className="h-8 w-8 cursor-pointer rounded border border-gray-300"
                value={company.primaryColor}
                onChange={(e) => setCompany({ primaryColor: e.target.value })}
              />
              <input
                className="w-full rounded border border-gray-300 px-2 py-1 text-xs"
                value={company.primaryColor}
                onChange={(e) => setCompany({ primaryColor: e.target.value })}
              />
            </div>
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-gray-600">Secondary Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                className="h-8 w-8 cursor-pointer rounded border border-gray-300"
                value={company.secondaryColor}
                onChange={(e) => setCompany({ secondaryColor: e.target.value })}
              />
              <input
                className="w-full rounded border border-gray-300 px-2 py-1 text-xs"
                value={company.secondaryColor}
                onChange={(e) => setCompany({ secondaryColor: e.target.value })}
              />
            </div>
          </div>
        </div>

        <label className="mb-1 block text-xs font-medium text-gray-600">Font Preference</label>
        <select
          className="w-full rounded border border-gray-300 px-2 py-1.5"
          value={company.fontFamily}
          onChange={(e) => setCompany({ fontFamily: e.target.value })}
        >
          {FONT_CHOICES.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </section>

      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Content</h2>
        <label className="mb-1 block text-xs font-medium text-gray-600">Heading</label>
        <input
          className="mb-3 w-full rounded border border-gray-300 px-2 py-1.5"
          value={company.heading}
          onChange={(e) => setCompany({ heading: e.target.value })}
        />
        <label className="mb-1 block text-xs font-medium text-gray-600">Subtitle (optional)</label>
        <input
          className="w-full rounded border border-gray-300 px-2 py-1.5"
          value={company.subtitle}
          onChange={(e) => setCompany({ subtitle: e.target.value })}
        />
      </section>

      <ImageryPanel />

      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
          AI Design Instructions
        </h2>
        <textarea
          className="mb-2 h-28 w-full resize-none rounded border border-gray-300 px-2 py-1.5"
          placeholder="Describe how you want your cover page to look. A rough idea is fine."
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
        />
        <button
          type="button"
          onClick={handleImprovePrompt}
          disabled={isImproving || !prompt.trim()}
          className="mb-2 w-full rounded border border-blue-300 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
        >
          {isImproving ? "Writing your prompt…" : "Help me write this"}
        </button>
        {improveError && <p className="mb-2 text-xs text-red-600">{improveError}</p>}
        {suggestion && (
          <div className="mb-2 rounded border border-blue-200 bg-blue-50 p-2">
            <p className="mb-1 text-[11px] font-semibold text-blue-800">Suggested prompt</p>
            <p className="mb-2 text-xs text-gray-700">{suggestion.prompt}</p>
            {suggestion.source !== "ai" && (
              <p className="mb-2 text-[11px] text-gray-500">The AI wasn't available, so this is a basic template.</p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onPromptChange(suggestion.prompt);
                  setSuggestion(null);
                }}
                className="flex-1 rounded bg-blue-600 px-2 py-1 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Use this
              </button>
              <button
                type="button"
                onClick={() => setSuggestion(null)}
                className="flex-1 rounded border border-gray-300 bg-white px-2 py-1 text-xs font-medium hover:bg-gray-50"
              >
                Keep mine
              </button>
            </div>
          </div>
        )}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {SAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => onPromptChange(sample.prompt)}
              className="rounded-full border border-gray-300 px-2.5 py-1 text-[11px] text-gray-600 hover:border-blue-400 hover:text-blue-600"
              title={sample.prompt}
            >
              {sample.label}
            </button>
          ))}
        </div>

        <label className="mb-1 block text-xs font-medium text-gray-600">Style override (optional)</label>
        <select
          className="mb-4 w-full rounded border border-gray-300 px-2 py-1.5"
          value={styleOverride}
          onChange={(e) => onStyleOverrideChange(e.target.value as StyleKey | "auto")}
        >
          <option value="auto">Auto (infer from prompt)</option>
          {STYLE_KEYS.map((k) => (
            <option key={k} value={k}>
              {STYLE_LABELS[k]}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating}
          className="mb-2 w-full rounded bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {isGenerating ? "Generating…" : "Generate Cover with AI"}
        </button>
        <button
          type="button"
          onClick={onGenerateVariations}
          disabled={isGenerating}
          className="w-full rounded border border-blue-600 px-3 py-2 text-sm font-semibold text-blue-600 hover:bg-blue-50 disabled:opacity-50"
        >
          Generate 3 Variations
        </button>
      </section>
    </div>
  );
}
