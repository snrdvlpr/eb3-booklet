import { v4 as uuid } from "uuid";
import { DesignDocument, designDocumentSchema } from "@/lib/validation/schema";
import { CompanyData } from "@/types/company";

const STORAGE_KEY = "eb3-cover-generator:saved-designs";

export interface SavedDesign {
  id: string;
  name: string;
  savedAt: string;
  company: CompanyData;
  design: DesignDocument;
}

function readAll(): SavedDesign[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedDesign[];
    return parsed.filter((d) => designDocumentSchema.safeParse(d.design).success);
  } catch {
    return [];
  }
}

function writeAll(designs: SavedDesign[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(designs));
}

export function listSavedDesigns(): SavedDesign[] {
  return readAll().sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function saveDesign(name: string, company: CompanyData, design: DesignDocument): SavedDesign {
  const all = readAll();
  const entry: SavedDesign = { id: uuid(), name, savedAt: new Date().toISOString(), company, design };
  writeAll([...all, entry]);
  return entry;
}

export function duplicateDesign(id: string): SavedDesign | null {
  const all = readAll();
  const source = all.find((d) => d.id === id);
  if (!source) return null;
  const copy: SavedDesign = {
    ...source,
    id: uuid(),
    name: `${source.name} (copy)`,
    savedAt: new Date().toISOString()
  };
  writeAll([...all, copy]);
  return copy;
}

export function deleteSavedDesign(id: string) {
  writeAll(readAll().filter((d) => d.id !== id));
}
