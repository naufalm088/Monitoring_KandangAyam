import { useState } from "react";
import { useToast } from "./toastContext";
import Icon from "./Icon";

export default function ExportButtons({
  onCsv,
  onPdf,
  disabled = false,
  csvLabel = "CSV",
  pdfLabel = "PDF",
  className = "",
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState("");

  async function run(kind, handler, successMessage) {
    if (!handler || busy) return;
    setBusy(kind);
    try {
      const result = await handler();
      if (result !== false) toast(successMessage, "success");
    } catch {
      toast(`Gagal membuat file ${kind.toUpperCase()}.`, "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className={`export-buttons ${className}`.trim()}>
      {onCsv ? (
        <button
          type="button"
          className="btn"
          onClick={() => run("csv", onCsv, "File CSV berhasil diunduh.")}
          disabled={disabled || !!busy}
          aria-busy={busy === "csv"}
        >
          <Icon name="download" size={17} />
          <span>{busy === "csv" ? "Menyiapkan..." : csvLabel}</span>
        </button>
      ) : null}
      {onPdf ? (
        <button
          type="button"
          className="btn"
          onClick={() => run("pdf", onPdf, "File PDF berhasil diunduh.")}
          disabled={disabled || !!busy}
          aria-busy={busy === "pdf"}
        >
          <Icon name="fileText" size={17} />
          <span>{busy === "pdf" ? "Menyiapkan..." : pdfLabel}</span>
        </button>
      ) : null}
    </div>
  );
}
