import { useRef, useState } from "react";
import { RICH_TOOLS, applyRichTool, richTextFocus } from "../lib/widgets.js";

/** A small rich text editor that writes HTML for Drupal's Basic or Full HTML formats. */
export default function RichText({ id, value, onChange, label }) {
  const [source, setSource] = useState(false);
  const editor = useRef(null);
  const emit = () => onChange(editor.current?.innerHTML ?? "");

  return (
    <div className={`rte${source ? " rte-source" : ""}`}>
      <div className="rte-toolbar" role="toolbar" aria-label={`${label} formatting`}>
        {RICH_TOOLS.map((tool, i) =>
          tool.sep ? (
            <span key={i} className="rte-sep" />
          ) : (
            <button key={tool.label} type="button" className={`rte-btn ${tool.className ?? ""}`} title={tool.label} aria-label={tool.label}
              disabled={source} onMouseDown={(e) => e.preventDefault()} onClick={() => applyRichTool(tool, editor.current) && emit()}>
              {tool.icon}
            </button>
          ),
        )}
        <button type="button" className={`rte-btn rte-html${source ? " is-on" : ""}`} aria-pressed={source} onClick={() => setSource((s) => !s)}>HTML</button>
      </div>
      {source ? (
        <textarea id={id} className="rte-code" rows={12} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <div id={id} className="rte-area prose" role="textbox" aria-multiline="true" aria-label={label} contentEditable suppressContentEditableWarning
          ref={(el) => {
            editor.current = el;
            // Set the HTML once per mount, so typing never moves the cursor.
            if (el && el.dataset.ready !== "1") {
              el.innerHTML = value || "";
              el.dataset.ready = "1";
            }
          }}
          onFocus={richTextFocus} onInput={emit} onBlur={emit} />
      )}
    </div>
  );
}
