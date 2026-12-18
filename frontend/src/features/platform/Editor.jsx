import { EditorContent, useEditor } from "@tiptap/react";
import { Extension, Node } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import { TextStyleKit } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import { useEffect, useRef, useState } from "react";
import { fileAsData } from "./shared";
import "./platform.css";

const Variable = Node.create({
  name: "variable",
  inline: true,
  group: "inline",
  atom: true,
  addAttributes: () => ({ key: { default: "" } }),
  renderHTML: ({ node }) => ["span", { class: "clinic-chip" }, node.attrs.key]
});
const Image = Node.create({
  name: "image",
  group: "block",
  atom: true,
  addAttributes: () => ({ src: { default: "" }, width: { default: 160 } }),
  renderHTML: ({ node }) => ["img", { src: node.attrs.src, width: node.attrs.width, alt: "Imagem do modelo" }]
});
const Break = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  renderHTML: () => ["div", { class: "clinic-break" }, "Quebra de página"]
});
const Indent = Extension.create({
  name: "indent",
  addGlobalAttributes: () => [
    {
      types: ["paragraph", "heading"],
      attributes: {
        indent: { default: 0, renderHTML: (a) => ({ style: "padding-left:" + a.indent * 16 + "pt" }) }
      }
    }
  ]
});
export const builtins = [
  "paciente.nome",
  "paciente.nascimento",
  "paciente.idade",
  "paciente.cpf",
  "paciente.escolaridade",
  "psicologo.nome",
  "psicologo.crp",
  "psicologo.logo",
  "consulta.data",
  "documento.data_emissao",
  "documento.cidade"
];
const extensions = [
  StarterKit.configure({
    link: false,
    code: false,
    codeBlock: false,
    blockquote: false,
    strike: false,
    horizontalRule: false,
    heading: { levels: [1, 2, 3] }
  }),
  TextStyleKit.configure({ backgroundColor: false, lineHeight: false }),
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  TableKit,
  Indent
];
export default function Editor({ content, onChange, fields, label, compact = false, readOnly = false, onCopySelection }) {
  const picker = useRef(),
    [error, fail] = useState("");
  const currentContent = useRef(content);
  const editor = useEditor({
    extensions: fields ? [...extensions, Variable, Image, Break] : extensions,
    content,
    editable: !readOnly,
    editorProps: {
      attributes: {
        "aria-label": label,
        role: "textbox",
        "aria-multiline": "true",
        ...(readOnly && { "aria-readonly": "true" })
      },
      transformPastedHTML: (html) =>
        html.replace(/<[^>]+>/g, (t) => (t.startsWith("</p") || t.startsWith("<br") ? "<br>" : ""))
    },
    onUpdate: ({ editor }) => {
      const next = editor.getJSON();
      currentContent.current = next;
      onChange?.(next);
    },
    shouldRerenderOnTransaction: true
  });
  useEffect(() => {
    if (!editor || currentContent.current === content) return;
    editor.commands.setContent(content, { emitUpdate: false });
    currentContent.current = content;
  }, [editor, content]);
  if (!editor) return null;
  if (readOnly) return <div className="clinic-editor"><EditorContent editor={editor} /></div>;
  const chain = () => editor.chain().focus();
  const btn = (label, work, active) => (
    <button
      key={label}
      type="button"
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={work}
    >
      {label}
    </button>
  );
  const menu = (title, items, onSelect) => (
    <select aria-label={title} value="" onChange={(e) => onSelect(e.target.value)}>
      <option value="" disabled>
        {title}
      </option>
      {items.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );
  const indent = (by) => {
    const type = editor.isActive("heading") ? "heading" : "paragraph";
    chain()
      .updateAttributes(type, {
        indent: Math.max(0, Math.min(5, (editor.getAttributes(type).indent || 0) + by))
      })
      .run();
  };
  const table = editor.isActive("table");
  return (
    <div className="clinic-editor">
      <div className="clinic-tools" role="group" aria-label="Formatação">
        {btn("Negrito", () => chain().toggleBold().run(), editor.isActive("bold"))}
        {btn("Itálico", () => chain().toggleItalic().run(), editor.isActive("italic"))}
        {btn("Sublinhado", () => chain().toggleUnderline().run(), editor.isActive("underline"))}
        {!compact && (
          <>
            {menu("Fonte", ["Helvetica", "Times", "Courier"], (v) => chain().setFontFamily(v).run())}
            {menu("Tamanho", [8, 10, 11, 12, 14, 16, 18, 20, 22, 24], (v) =>
              chain()
                .setFontSize(v + "pt")
                .run()
            )}
            <input
              type="color"
              aria-label="Cor do texto"
              onChange={(e) => chain().setColor(e.target.value).run()}
            />
            {menu("Alinhar", ["Esquerda", "Centro", "Direita", "Justificar"], (v) =>
              chain()
                .setTextAlign({ Esquerda: "left", Centro: "center", Direita: "right", Justificar: "justify" }[v])
                .run()
            )}
            {btn("− Recuo", () => indent(-1))}
            {btn("+ Recuo", () => indent(1))}
          </>
        )}
        {btn("• Lista", () => chain().toggleBulletList().run())}
        {btn("1. Lista", () => chain().toggleOrderedList().run())}
        {!compact && !table && btn("Tabela", () => chain().insertTable({ rows: 2, cols: 2, withHeaderRow: true }).run())}
        {table && (
          <>
            {btn("+ Linha", () => chain().addRowAfter().run())}
            {btn("+ Coluna", () => chain().addColumnAfter().run())}
            {btn("Remover tabela", () => chain().deleteTable().run())}
          </>
        )}
        {fields && (
          <>
            {menu("Inserir campo", [...builtins, ...fields.map((f) => f.key)], (key) =>
              chain().insertContent({ type: "variable", attrs: { key } }).run()
            )}
            {btn("Imagem", () => picker.current.click())}
            <input
              hidden
              type="file"
              ref={picker}
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const file = e.target.files[0];
                e.target.value = "";
                if (!file) return;
                try {
                  const src = await fileAsData(file);
                  chain()
                    .insertContent({ type: "image", attrs: { src, width: 160 } })
                    .run();
                  fail("");
                } catch (err) {
                  fail(err.message);
                }
              }}
            />
            {editor.isActive("image") && (
              <label>
                Largura
                <input
                  type="range"
                  min="40"
                  max="480"
                  value={editor.getAttributes("image").width}
                  onChange={(e) =>
                    chain()
                      .updateAttributes("image", { width: Number(e.target.value) })
                      .run()
                  }
                />
              </label>
            )}
            {btn("Quebra de página", () => chain().insertContent({ type: "pageBreak" }).run())}
          </>
        )}
        {btn("Desfazer", () => chain().undo().run())}
        {onCopySelection && (
          <button type="button" disabled={editor.state.selection.empty}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              const { from, to } = editor.state.selection;
              onCopySelection(editor.state.doc.textBetween(from, to, "\n"));
            }}>
            Copiar seleção para evolução
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <EditorContent editor={editor} />
    </div>
  );
}
