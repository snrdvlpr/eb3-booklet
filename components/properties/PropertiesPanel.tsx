"use client";

import { DesignDocument, PageElement, REQUIRED_ROLES, TextElement, ImageElement, ShapeElement, LineElement } from "@/lib/validation/schema";
import { useEditorStore, newElementId } from "@/lib/store/editorStore";
import { FONT_CHOICES } from "@/types/company";
import { resolveStockImage } from "@/lib/design/stockImages";

const FONT_WEIGHTS = [
  { value: 400, label: "Regular" },
  { value: 500, label: "Medium" },
  { value: 600, label: "Semibold" },
  { value: 700, label: "Bold" },
  { value: 800, label: "Extrabold" }
];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <label className="mb-1 block text-xs font-medium text-gray-600">{label}</label>
      {children}
    </div>
  );
}

function newTextElement(doc: DesignDocument): TextElement {
  return {
    id: newElementId("text"),
    type: "text",
    role: "generic",
    x: doc.page.width / 2 - 100,
    y: doc.page.height / 2 - 20,
    width: 200,
    height: 40,
    rotation: 0,
    opacity: 1,
    zIndex: doc.elements.length,
    editable: true,
    locked: false,
    value: "New text",
    fontFamily: "Inter",
    fontSize: 20,
    fontWeight: 400,
    color: "#111111",
    align: "left",
    lineHeight: 1.2
  };
}

function newImageElement(doc: DesignDocument): ImageElement {
  return {
    id: newElementId("image"),
    type: "image",
    role: "generic",
    x: doc.page.width / 2 - 100,
    y: doc.page.height / 2 - 75,
    width: 200,
    height: 150,
    rotation: 0,
    opacity: 1,
    zIndex: doc.elements.length,
    editable: true,
    locked: false,
    src: "",
    fit: "contain",
    borderRadius: 0
  };
}

function newShapeElement(doc: DesignDocument): ShapeElement {
  return {
    id: newElementId("shape"),
    type: "shape",
    role: "generic",
    x: doc.page.width / 2 - 60,
    y: doc.page.height / 2 - 60,
    width: 120,
    height: 120,
    rotation: 0,
    opacity: 1,
    zIndex: doc.elements.length,
    editable: true,
    locked: false,
    shape: "rect",
    fill: doc.design.primaryColor,
    strokeWidth: 0,
    borderRadius: 0
  };
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function PropertiesPanel({ design }: { design: DesignDocument }) {
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const updateElement = useEditorStore((s) => s.updateElement);
  const deleteElement = useEditorStore((s) => s.deleteElement);
  const addElement = useEditorStore((s) => s.addElement);
  const commit = useEditorStore((s) => s.commit);

  const el = design.elements.find((e) => e.id === selectedElementId) ?? null;

  return (
    <div className="flex h-full flex-col overflow-y-auto scrollbar-thin p-3 text-sm">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
        {el ? "Element Properties" : "Add Elements"}
      </h2>

      {!el && (
        <div className="mb-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => addElement(newTextElement(design))}
            className="rounded border border-gray-300 px-2.5 py-1.5 text-left text-xs font-medium hover:bg-gray-50"
          >
            + Add Text
          </button>
          <button
            type="button"
            onClick={() => addElement(newImageElement(design))}
            className="rounded border border-gray-300 px-2.5 py-1.5 text-left text-xs font-medium hover:bg-gray-50"
          >
            + Add Image
          </button>
          <button
            type="button"
            onClick={() => addElement(newShapeElement(design))}
            className="rounded border border-gray-300 px-2.5 py-1.5 text-left text-xs font-medium hover:bg-gray-50"
          >
            + Add Shape
          </button>

          <Field label="Page Background Color">
            <input
              type="color"
              className="h-8 w-full cursor-pointer rounded border border-gray-300"
              value={design.page.backgroundColor}
              onChange={(e) => commit((doc) => ({ ...doc, page: { ...doc.page, backgroundColor: e.target.value } }))}
            />
          </Field>

          <p className="mt-2 text-xs text-gray-400">Select an element on the canvas or in Layers to edit it.</p>
        </div>
      )}

      {el && (
        <>
          {REQUIRED_ROLES.includes(el.role) && (
            <p className="mb-3 rounded bg-amber-50 px-2 py-1.5 text-[11px] text-amber-700">
              This element carries required business data ({el.role}). It can be restyled and repositioned, but
              cannot be deleted.
            </p>
          )}

          {el.type === "text" && <TextProperties el={el} onChange={(patch) => updateElement(el.id, patch)} />}
          {el.type === "image" && <ImageProperties el={el} onChange={(patch) => updateElement(el.id, patch)} />}
          {el.type === "shape" && <ShapeProperties el={el} onChange={(patch) => updateElement(el.id, patch)} />}
          {el.type === "line" && <LineProperties el={el} onChange={(patch) => updateElement(el.id, patch)} />}

          <CommonGeometry el={el} onChange={(patch) => updateElement(el.id, patch)} />

          {!REQUIRED_ROLES.includes(el.role) && (
            <button
              type="button"
              onClick={() => deleteElement(el.id)}
              className="mt-4 w-full rounded border border-red-300 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
            >
              Delete Element
            </button>
          )}
        </>
      )}
    </div>
  );
}

function CommonGeometry({ el, onChange }: { el: PageElement; onChange: (patch: Partial<PageElement>) => void }) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-gray-100 pt-3">
      <Field label="X">
        <input
          type="number"
          className="w-full rounded border border-gray-300 px-2 py-1"
          value={Math.round(el.x)}
          onChange={(e) => onChange({ x: Number(e.target.value) })}
        />
      </Field>
      <Field label="Y">
        <input
          type="number"
          className="w-full rounded border border-gray-300 px-2 py-1"
          value={Math.round(el.y)}
          onChange={(e) => onChange({ y: Number(e.target.value) })}
        />
      </Field>
      <Field label="Width">
        <input
          type="number"
          className="w-full rounded border border-gray-300 px-2 py-1"
          value={Math.round(el.width)}
          onChange={(e) => onChange({ width: Number(e.target.value) })}
        />
      </Field>
      <Field label="Height">
        <input
          type="number"
          className="w-full rounded border border-gray-300 px-2 py-1"
          value={Math.round(el.height)}
          onChange={(e) => onChange({ height: Number(e.target.value) })}
        />
      </Field>
      <Field label="Opacity">
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          className="w-full"
          value={el.opacity}
          onChange={(e) => onChange({ opacity: Number(e.target.value) })}
        />
      </Field>
    </div>
  );
}

function TextProperties({ el, onChange }: { el: TextElement; onChange: (patch: Partial<TextElement>) => void }) {
  return (
    <>
      <Field label="Text Content">
        <textarea
          className="h-16 w-full resize-none rounded border border-gray-300 px-2 py-1.5"
          value={el.value}
          onChange={(e) => onChange({ value: e.target.value })}
        />
      </Field>
      <Field label="Font Family">
        <select
          className="w-full rounded border border-gray-300 px-2 py-1.5"
          value={el.fontFamily}
          onChange={(e) => onChange({ fontFamily: e.target.value })}
        >
          {[...new Set([el.fontFamily, ...FONT_CHOICES])].map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </Field>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <Field label="Font Size">
          <input
            type="number"
            className="w-full rounded border border-gray-300 px-2 py-1"
            value={el.fontSize}
            onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
          />
        </Field>
        <Field label="Font Weight">
          <select
            className="w-full rounded border border-gray-300 px-2 py-1"
            value={el.fontWeight}
            onChange={(e) => onChange({ fontWeight: Number(e.target.value) })}
          >
            {FONT_WEIGHTS.map((w) => (
              <option key={w.value} value={w.value}>
                {w.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Color">
        <input
          type="color"
          className="h-8 w-full cursor-pointer rounded border border-gray-300"
          value={el.color}
          onChange={(e) => onChange({ color: e.target.value })}
        />
      </Field>
      <Field label="Alignment">
        <div className="flex gap-1">
          {(["left", "center", "right"] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => onChange({ align: a })}
              className={`flex-1 rounded border px-2 py-1 text-xs capitalize ${
                el.align === a ? "border-blue-500 bg-blue-50 text-blue-700" : "border-gray-300 hover:bg-gray-50"
              }`}
            >
              {a}
            </button>
          ))}
        </div>
      </Field>
    </>
  );
}

function ImageProperties({ el, onChange }: { el: ImageElement; onChange: (patch: Partial<ImageElement>) => void }) {
  const openImagePicker = useEditorStore((s) => s.openImagePicker);
  const isLogo = el.role === "companyLogo";

  async function handleLogoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    onChange({ src: await fileToDataUrl(file), stockImageId: null });
  }

  const stockImage = el.stockImageId ? resolveStockImage(el.stockImageId) : undefined;

  return (
    <>
      {stockImage && (
        <p className="mb-3 rounded bg-blue-50 px-2 py-1.5 text-[11px] text-blue-700">
          Stock image: {stockImage.title}
        </p>
      )}

      {isLogo ? (
        <Field label="Replace Logo">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/svg+xml"
            onChange={handleLogoFile}
            className="w-full text-xs file:mr-2 file:rounded file:border-0 file:bg-gray-100 file:px-2 file:py-1"
          />
        </Field>
      ) : (
        <Field label="Background Image">
          <button
            type="button"
            onClick={() => openImagePicker(el.id)}
            className="w-full rounded border border-gray-300 px-2.5 py-1.5 text-xs font-medium hover:bg-gray-50"
          >
            {el.src ? "Change Image…" : "Choose Image…"}
          </button>
        </Field>
      )}
      <Field label="Fit">
        <select
          className="w-full rounded border border-gray-300 px-2 py-1.5"
          value={el.fit}
          onChange={(e) => onChange({ fit: e.target.value as ImageElement["fit"] })}
        >
          <option value="cover">Cover</option>
          <option value="contain">Contain</option>
          <option value="fill">Fill</option>
        </select>
      </Field>
      <Field label="Corner Radius">
        <input
          type="number"
          className="w-full rounded border border-gray-300 px-2 py-1"
          value={el.borderRadius}
          onChange={(e) => onChange({ borderRadius: Number(e.target.value) })}
        />
      </Field>
    </>
  );
}

function ShapeProperties({ el, onChange }: { el: ShapeElement; onChange: (patch: Partial<ShapeElement>) => void }) {
  return (
    <>
      <Field label="Shape">
        <select
          className="w-full rounded border border-gray-300 px-2 py-1.5"
          value={el.shape}
          onChange={(e) => onChange({ shape: e.target.value as ShapeElement["shape"] })}
        >
          <option value="rect">Rectangle</option>
          <option value="ellipse">Ellipse</option>
          <option value="triangle">Triangle</option>
        </select>
      </Field>
      <Field label="Fill Color">
        <input
          type="color"
          className="h-8 w-full cursor-pointer rounded border border-gray-300"
          value={el.fill}
          onChange={(e) => onChange({ fill: e.target.value })}
        />
      </Field>
      {el.shape === "rect" && (
        <Field label="Corner Radius">
          <input
            type="number"
            className="w-full rounded border border-gray-300 px-2 py-1"
            value={el.borderRadius}
            onChange={(e) => onChange({ borderRadius: Number(e.target.value) })}
          />
        </Field>
      )}
    </>
  );
}

function LineProperties({ el, onChange }: { el: LineElement; onChange: (patch: Partial<LineElement>) => void }) {
  return (
    <>
      <Field label="Color">
        <input
          type="color"
          className="h-8 w-full cursor-pointer rounded border border-gray-300"
          value={el.color}
          onChange={(e) => onChange({ color: e.target.value })}
        />
      </Field>
      <Field label="Thickness">
        <input
          type="number"
          className="w-full rounded border border-gray-300 px-2 py-1"
          value={el.strokeWidth}
          onChange={(e) => onChange({ strokeWidth: Number(e.target.value) })}
        />
      </Field>
    </>
  );
}
