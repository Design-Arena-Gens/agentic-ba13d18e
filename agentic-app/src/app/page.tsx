"use client";

import {
  ChangeEvent,
  DragEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { parseHandwrittenText } from "@/lib/handwriting-agent";
import { loadFromStorage, saveToStorage, STORAGE_KEYS } from "@/lib/storage";
import { Download, Loader2, Sparkles, Trash2, Upload } from "lucide-react";
import { v4 as uuidv4 } from "uuid";

type StructuredRow = {
  id: string;
  fields: Record<string, string>;
  raw: string;
  sourceFile?: string;
};

type Extraction = {
  fileName: string;
  text: string;
  appendedRows: number;
  createdAt: number;
};

const MAX_RECENT_EXTRACTIONS = 5;

export default function Home() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rows, setRows] = useState<StructuredRow[]>([]);
  const [recentExtractions, setRecentExtractions] = useState<Extraction[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);

  useEffect(() => {
    const storedRows = loadFromStorage<StructuredRow[]>(
      STORAGE_KEYS.rows,
      []
    );
    if (Array.isArray(storedRows) && storedRows.length) {
      setRows(storedRows);
    }
    const storedExtractions = loadFromStorage<Extraction[]>(
      STORAGE_KEYS.extractions,
      []
    );
    if (Array.isArray(storedExtractions) && storedExtractions.length) {
      setRecentExtractions(storedExtractions);
    }
  }, []);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.rows, rows);
  }, [rows]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.extractions, recentExtractions);
  }, [recentExtractions]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const columns = useMemo(() => {
    const columnSet = new Set<string>();
    rows.forEach((row) => {
      Object.keys(row.fields).forEach((key) => columnSet.add(key));
    });
    return Array.from(columnSet);
  }, [rows]);

  const onSelectFile = useCallback(
    (file: File | null) => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }

      if (!file) {
        setSelectedFile(null);
        setPreviewUrl(null);
        return;
      }

      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    },
    [previewUrl]
  );

  const handleFileInputChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      onSelectFile(file ?? null);
    },
    [onSelectFile]
  );

  const handleDrop = useCallback(
    (event: DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      event.stopPropagation();
      const file = event.dataTransfer.files?.[0];
      onSelectFile(file ?? null);
    },
    [onSelectFile]
  );

  const handleDragOver = useCallback((event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
  }, []);

  const handleProcess = useCallback(async () => {
    if (!selectedFile) {
      setStatusMessage("Upload a handwritten image to process.");
      return;
    }

    try {
      setIsProcessing(true);
      setStatusMessage("Recognizing handwriting...");
      setOcrProgress(0);

      const { default: Tesseract } = await import("tesseract.js");
      const result = await Tesseract.recognize(selectedFile, "eng", {
        logger: (message) => {
          if (
            message.status === "recognizing text" &&
            typeof message.progress === "number"
          ) {
            setOcrProgress(message.progress);
          }
        },
      });

      const text = result.data.text.trim();

      if (!text) {
        setStatusMessage("No text detected. Try a clearer image.");
        return;
      }

      setStatusMessage("Parsing structured rows...");
      const parsed = parseHandwrittenText(text);

      if (!parsed.rows.length) {
        setStatusMessage("No rows detected. Edit the extraction manually.");
        return;
      }

      const structuredRows = parsed.rows.map((row) => ({
        id: uuidv4(),
        fields: row.fields,
        raw: row.rawBlock,
        sourceFile: selectedFile.name,
      }));

      setRows((previous) => [...previous, ...structuredRows]);
      setRecentExtractions((previous) => {
        const next = [
          {
            fileName: selectedFile.name,
            text,
            appendedRows: structuredRows.length,
            createdAt: Date.now(),
          },
          ...previous,
        ].slice(0, MAX_RECENT_EXTRACTIONS);
        return next;
      });

      const rowWord = structuredRows.length === 1 ? "row" : "rows";
      setStatusMessage(
        `Appended ${structuredRows.length} ${rowWord} from ${selectedFile.name}.`
      );

      setSelectedFile(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
    } catch (error) {
      console.error(error);
      setStatusMessage("Something went wrong while processing the image.");
    } finally {
      setIsProcessing(false);
      setOcrProgress(0);
    }
  }, [previewUrl, selectedFile]);

  const handleDeleteRow = useCallback((id: string) => {
    setRows((previous) => previous.filter((row) => row.id !== id));
  }, []);

  const handleClearAll = useCallback(() => {
    setRows([]);
    setRecentExtractions([]);
    setStatusMessage("Cleared all stored rows.");
  }, []);

  const handleExportCsv = useCallback(() => {
    if (!rows.length) {
      setStatusMessage("Nothing to export yet.");
      return;
    }

    const headers = columns.length ? columns : ["Data"];
    const csvLines = [
      headers.join(","),
      ...rows.map((row) =>
        headers
          .map((header) => {
            const value = row.fields[header] ?? "";
            const escaped = value.replace(/"/g, '""');
            return `"${escaped}"`;
          })
          .join(",")
      ),
    ];

    const blob = new Blob([csvLines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "handwriting-agent-rows.csv";
    anchor.click();
    URL.revokeObjectURL(url);

    setStatusMessage("Exported rows to CSV.");
  }, [columns, rows]);

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-slate-100 via-white to-slate-200">
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-6 py-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500 text-white shadow-inner shadow-indigo-300/60">
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">
                Handwriting Intake Agent
              </h1>
              <p className="text-sm text-slate-600">
                Upload handwritten forms and let the agent append structured rows automatically.
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-600 shadow-sm transition hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-500"
            >
              <Trash2 className="h-4 w-4" />
              Clear All
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-10">
        <section className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/40 lg:grid-cols-[1fr,360px]">
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                1. Upload handwritten data
              </h2>
              <p className="text-sm text-slate-600">
                Drop a photo or scan of a handwritten table, receipt, or form. Supported formats: PNG, JPG, JPEG.
              </p>
            </div>
            <label
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              className="flex min-h-[200px] cursor-pointer flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center transition hover:border-indigo-400 hover:bg-indigo-50"
            >
              <Upload className="h-10 w-10 text-indigo-500" />
              <div className="space-y-1">
                <p className="text-base font-semibold text-slate-900">
                  Drop your image here or click to browse
                </p>
                <p className="text-sm text-slate-600">
                  {selectedFile ? selectedFile.name : "Maximum file size 8 MB"}
                </p>
              </div>
              <input
                type="file"
                accept="image/png,image/jpeg,image/jpg"
                onChange={handleFileInputChange}
                className="hidden"
              />
            </label>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              <p className="font-medium text-slate-800">How it works</p>
              <ol className="mt-2 list-inside list-decimal space-y-1">
                <li>On-device handwriting OCR runs with Tesseract.js.</li>
                <li>Our agent inspects the text and infers column labels.</li>
                <li>Detected rows append to your intake table automatically.</li>
              </ol>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-slate-800">Preview</h3>
              <div className="mt-3 flex h-64 items-center justify-center rounded-xl bg-white">
                {previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewUrl}
                    alt="Selected preview"
                    className="max-h-60 rounded-lg object-contain"
                  />
                ) : (
                  <p className="text-sm text-slate-500">No file selected yet.</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleProcess}
              disabled={isProcessing || !selectedFile}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-200 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processing...
                  {ocrProgress > 0 && (
                    <span className="text-xs text-indigo-100">
                      {(ocrProgress * 100).toFixed(0)}%
                    </span>
                  )}
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Process &amp; Append
                </>
              )}
            </button>
            {statusMessage && (
              <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-700">
                {statusMessage}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-lg shadow-slate-200/60">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                2. Structured intake table
              </h2>
              <p className="text-sm text-slate-600">
                Review, edit, or remove the structured rows detected from your uploads.
              </p>
            </div>
            <p className="text-sm text-slate-500">
              {rows.length
                ? `Currently tracking ${rows.length} ${rows.length === 1 ? "row" : "rows"}.`
                : "No rows yet. Upload a handwritten document to begin."}
            </p>
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200">
            <div className="w-full overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    {columns.map((column) => (
                      <th
                        key={column}
                        scope="col"
                        className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500"
                      >
                        {column}
                      </th>
                    ))}
                    <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wide text-slate-500">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {rows.length ? (
                    rows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/80">
                        {columns.map((column) => (
                          <td key={column} className="px-4 py-3 text-slate-700">
                            {row.fields[column] ?? (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        ))}
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.id)}
                            className="inline-flex items-center gap-2 rounded-lg border border-transparent px-3 py-1 text-sm font-medium text-red-600 transition hover:bg-red-100"
                          >
                            <Trash2 className="h-4 w-4" />
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={columns.length + 1}
                        className="px-6 py-8 text-center text-sm text-slate-500"
                      >
                        Awaiting your first extraction.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-lg shadow-slate-200/60">
          <h2 className="text-lg font-semibold text-slate-900">Recent extractions</h2>
          <p className="text-sm text-slate-600">
            Inspect the raw transcription captured for your last uploads.
          </p>
          <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {recentExtractions.length ? (
              recentExtractions.map((extraction) => (
                <article
                  key={extraction.createdAt + extraction.fileName}
                  className="flex h-full flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-slate-800">
                      {extraction.fileName}
                    </p>
                    <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-indigo-600 shadow">
                      +{extraction.appendedRows}
                    </span>
                  </div>
                  <p className="line-clamp-5 whitespace-pre-wrap text-slate-600">
                    {extraction.text}
                  </p>
                  <p className="mt-auto text-xs text-slate-400">
                    {new Date(extraction.createdAt).toLocaleString()}
                  </p>
                </article>
              ))
            ) : (
              <p className="text-sm text-slate-500">
                No extractions yet. They will show up here after your first upload.
              </p>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white/60 py-6">
        <div className="mx-auto flex w-full max-w-6xl flex-col justify-between gap-2 px-6 text-sm text-slate-500 sm:flex-row">
          <span>
            Built with on-device OCR and autonomous parsing for handwritten data intake.
          </span>
          <span>Ready for deployment on Vercel.</span>
        </div>
      </footer>
    </div>
  );
}
