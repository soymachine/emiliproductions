"use client";

import Bold from "@tiptap/extension-bold";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { UndoRedo } from "@tiptap/extensions";
import type { JSONContent } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Bold as BoldIcon } from "lucide-react";
import { useEffect, useRef, type CSSProperties } from "react";
import { parseRichText, serializeRichText, type Segment } from "@/lib/richText";
import { cn } from "@/lib/utils";

function toDoc(text: string): JSONContent {
  return {
    type: "doc",
    content: parseRichText(text).map((segs) => ({
      type: "paragraph",
      content: segs.filter((s) => s.text).map((s) => ({ type: "text", text: s.text, ...(s.bold ? { marks: [{ type: "bold" }] } : {}) })),
    })),
  };
}

function fromDoc(doc: JSONContent): string {
  const lines: Segment[][] = (doc.content ?? []).map((p) =>
    (p.content ?? []).map((n) => ({ text: n.text ?? "", bold: !!n.marks?.some((m) => m.type === "bold") })),
  );
  return serializeRichText(lines);
}

/**
 * Cuadro de texto con un único formato: negrita.
 * Se usa como un textarea: recibe y devuelve texto (con las negritas entre "**").
 * La primera línea se ve siempre en negrita porque así sale en el PDF.
 */
export function BoldTextEditor({
  value,
  onChange,
  disabled,
  minLines = 7,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  minLines?: number;
}) {
  // Siempre la última versión de value/onChange: el editor guarda su callback al crearse.
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };

  const editor = useEditor({
    extensions: [Document, Paragraph, Text, Bold, UndoRedo],
    content: toDoc(value),
    editable: !disabled,
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "outline-none leading-snug whitespace-pre-wrap" },
    },
    // Solo se avisa si el texto ha cambiado de verdad (no al activar/desactivar la edición, etc.).
    onUpdate: ({ editor }) => {
      const v = fromDoc(editor.getJSON());
      if (v !== latest.current.value) latest.current.onChange(v);
    },
  });

  // Si el texto cambia desde fuera (duplicar línea, cargar artículo…), se refleja en el editor.
  useEffect(() => {
    if (editor && fromDoc(editor.getJSON()) !== value) editor.commands.setContent(toDoc(value), { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    if (editor && editor.isEditable === Boolean(disabled)) editor.setEditable(!disabled, false);
  }, [editor, disabled]);

  const isBold = !!useEditorState({ editor, selector: (ctx) => ctx.editor?.isActive("bold") ?? false });

  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-lg border border-input bg-card text-foreground shadow-xs transition-colors hover:border-slate-400 focus-within:border-ring focus-within:ring-4 focus-within:ring-ring/15",
        disabled && "cursor-not-allowed bg-muted opacity-70",
      )}
    >
      {!disabled ? (
        <div className="flex items-center gap-2 border-b border-input bg-muted/40 px-2 py-1.5">
          <button
            type="button"
            title="Negrita (Ctrl+B)"
            aria-pressed={isBold}
            // onMouseDown para no perder la selección del texto al pulsar el botón.
            onMouseDown={(e) => {
              e.preventDefault();
              editor?.chain().focus().toggleBold().run();
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition [&_svg]:size-4",
              isBold ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <BoldIcon strokeWidth={3} /> Negrita
          </button>
          <span className="hidden text-xs text-muted-foreground sm:inline">Selecciona el texto y pulsa «Negrita»</span>
        </div>
      ) : null}
      <EditorContent
        editor={editor}
        className="cursor-text px-4 py-3 [&_.ProseMirror]:min-h-[var(--min-h)] [&_.ProseMirror]:outline-none! [&_.ProseMirror>p:first-child]:font-semibold [&_strong]:font-bold"
        style={{ "--min-h": `${minLines * 1.375}rem` } as CSSProperties}
      />
    </div>
  );
}
