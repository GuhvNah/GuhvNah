import { useEffect, useRef, useState } from "react";
import { getPdf } from "../lib/db";
import { pdfjsReady } from "../lib/importPdf";
import { back, useRecipes } from "../lib/store";

/** Renders the original PDF in-app (more reliable than opening blob URLs on phones). */
export function PdfViewer({ id }: { id: string }) {
  const { recipes } = useRecipes();
  const r = recipes.find((x) => x.id === id);
  const holder = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const pdf = await getPdf(id);
      if (!pdf) return setError("The original PDF isn't stored for this recipe.");
      setBlob(pdf);
      const pdfjs = await pdfjsReady();
      const doc = await pdfjs.getDocument({ data: new Uint8Array(await pdf.arrayBuffer()) }).promise;
      const el = holder.current;
      if (!el || cancelled) return;
      el.innerHTML = "";
      const width = el.clientWidth;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: (width / base.width) * dpr });
        const canvas = document.createElement("canvas");
        canvas.width = vp.width;
        canvas.height = vp.height;
        canvas.style.width = "100%";
        el.appendChild(canvas);
        await page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp }).promise;
        if (cancelled) break;
      }
      doc.destroy();
    })().catch((e) => setError(String(e)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function share() {
    if (!blob || !r) return;
    const file = new File([blob], r.fileName || `${r.title}.pdf`, { type: "application/pdf" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: r.title }).catch(() => {});
    } else {
      window.open(URL.createObjectURL(blob), "_blank");
    }
  }

  return (
    <div className="page pdf-page">
      <header className="detail-bar">
        <button className="icon-btn" aria-label="Back" onClick={() => back(`/r/${id}`)}>
          ‹
        </button>
        <span className="bar-title">{r?.title ?? "PDF"}</span>
        <button className="pill" onClick={share} disabled={!blob}>
          Share
        </button>
      </header>
      {error && <p className="empty">{error}</p>}
      <div ref={holder} className="pdf-pages" />
    </div>
  );
}
