import { create } from "zustand";
import { v4 as uuid } from "uuid";
import { DesignDocument, PageElement } from "@/lib/validation/schema";
import { CompanyData, DEFAULT_COMPANY_DATA } from "@/types/company";
import { CoverPhotoChoice } from "@/lib/photos/types";

const MAX_HISTORY = 50;

/** Picker target when no cover exists yet: the photo is kept for generation. */
export const COVER_PHOTO_TARGET = "__cover-photo__";

interface EditorState {
  company: CompanyData;
  design: DesignDocument | null;
  selectedElementId: string | null;

  /** True once the user has manually edited the current design. Regenerate
   * checks this to warn before discarding hand-made edits. */
  isDirty: boolean;

  past: DesignDocument[];
  future: DesignDocument[];

  provider: string | null;
  variations: DesignDocument[] | null;

  /** Id of the image element the StockImagePickerModal is currently open
   * for, or null when closed. Ephemeral UI state, not part of the design. */
  imagePickerTargetId: string | null;
  /** Search to run when the picker opens. */
  imagePickerQuery: string;
  openImagePicker: (id: string, query?: string) => void;
  closeImagePicker: () => void;

  /** The user's photo decision, sent with each generation so Regenerate and
   * Variations keep it. */
  coverPhotoChoice: CoverPhotoChoice;
  setCoverPhotoChoice: (choice: CoverPhotoChoice) => void;

  setCompany: (patch: Partial<CompanyData>) => void;

  /** Replace the whole design (after generation, import, or load). Resets
   * undo history and the dirty flag — this is a fresh baseline, not an edit. */
  loadDesign: (doc: DesignDocument, provider?: string | null) => void;

  setVariations: (docs: DesignDocument[] | null) => void;

  selectElement: (id: string | null) => void;

  /** Apply a user edit. Pushes the current state onto the undo stack first. */
  commit: (updater: (doc: DesignDocument) => DesignDocument) => void;

  updateElement: (id: string, patch: Partial<PageElement>) => void;
  addElement: (el: PageElement) => void;
  deleteElement: (id: string) => void;
  moveLayer: (id: string, direction: "up" | "down") => void;

  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  reset: () => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  company: DEFAULT_COMPANY_DATA,
  design: null,
  selectedElementId: null,
  isDirty: false,
  past: [],
  future: [],
  provider: null,
  variations: null,
  imagePickerTargetId: null,
  imagePickerQuery: "",
  coverPhotoChoice: null,

  openImagePicker: (id, query = "") => set({ imagePickerTargetId: id, imagePickerQuery: query }),
  closeImagePicker: () => set({ imagePickerTargetId: null }),
  setCoverPhotoChoice: (choice) => set({ coverPhotoChoice: choice }),

  setCompany: (patch) => set((s) => ({ company: { ...s.company, ...patch } })),

  loadDesign: (doc, provider = null) =>
    set({
      design: doc,
      past: [],
      future: [],
      isDirty: false,
      selectedElementId: null,
      provider: provider ?? get().provider,
      variations: null
    }),

  setVariations: (docs) => set({ variations: docs }),

  selectElement: (id) => set({ selectedElementId: id }),

  commit: (updater) => {
    const { design, past } = get();
    if (!design) return;
    const next = updater(design);
    set({
      design: next,
      past: [...past, design].slice(-MAX_HISTORY),
      future: [],
      isDirty: true
    });
  },

  updateElement: (id, patch) => {
    get().commit((doc) => ({
      ...doc,
      elements: doc.elements.map((el) => (el.id === id ? ({ ...el, ...patch } as PageElement) : el))
    }));
  },

  addElement: (el) => {
    get().commit((doc) => ({ ...doc, elements: [...doc.elements, el] }));
    set({ selectedElementId: el.id });
  },

  deleteElement: (id) => {
    get().commit((doc) => ({ ...doc, elements: doc.elements.filter((el) => el.id !== id) }));
    if (get().selectedElementId === id) set({ selectedElementId: null });
  },

  moveLayer: (id, direction) => {
    get().commit((doc) => {
      const elements = [...doc.elements];
      const index = elements.findIndex((el) => el.id === id);
      if (index === -1) return doc;
      const swapWith = direction === "up" ? index + 1 : index - 1;
      if (swapWith < 0 || swapWith >= elements.length) return doc;
      [elements[index], elements[swapWith]] = [elements[swapWith], elements[index]];
      // Layer order in the array IS z-order (last = topmost). Keep zIndex in sync.
      const reindexed = elements.map((el, i) => ({ ...el, zIndex: i }));
      return { ...doc, elements: reindexed };
    });
  },

  undo: () => {
    const { past, design, future } = get();
    if (past.length === 0 || !design) return;
    const previous = past[past.length - 1];
    set({
      design: previous,
      past: past.slice(0, -1),
      future: [design, ...future],
      isDirty: true
    });
  },

  redo: () => {
    const { future, design, past } = get();
    if (future.length === 0 || !design) return;
    const next = future[0];
    set({
      design: next,
      future: future.slice(1),
      past: [...past, design],
      isDirty: true
    });
  },

  canUndo: () => get().past.length > 0,
  canRedo: () => get().future.length > 0,

  reset: () =>
    set({
      design: null,
      selectedElementId: null,
      isDirty: false,
      past: [],
      future: [],
      provider: null,
      variations: null,
      coverPhotoChoice: null
    })
}));

export function newElementId(prefix: string): string {
  return `${prefix}-${uuid().slice(0, 8)}`;
}
