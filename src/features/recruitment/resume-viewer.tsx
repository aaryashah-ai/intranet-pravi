"use client";

import { Download, ZoomIn, ZoomOut } from "lucide-react";
import type { PDFPageProxy } from "pdfjs-dist";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { resumeUrl, type ResumeFile } from "@/shared/api/recruitment";
import { dayOf, formatDate, plural } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { LoadState } from "@/shared/ui/load-state";
import { Select } from "@/shared/ui/select";

/** 1 is the page at the width that fits. */
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2];
/** In pixels. A page is never wider than this at zoom 1, so more of it is on the screen. */
const WIDEST = 760;
/** From this width on, two pages fit next to each other. */
const READABLE = 600;
/** Same as the gap and padding in resume-viewer.css. */
const GAP = 16;

const loadPdfjs = async () => {
  // the build for browsers that are a few years old too
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  return pdfjs;
};
type Pdfjs = Awaited<ReturnType<typeof loadPdfjs>>;

interface Opened {
  pdfjs: Pdfjs;
  pages: PDFPageProxy[];
}

/** The resume, with only what a reader needs: zoom and download. The newest file opens first. */
export function Documents({ files }: { files: ResumeFile[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const file = files.find((f) => f.id === picked) ?? files.at(-1);
  if (!file) return <EmptyState title="No Resume" note="No resume file is attached." />;
  return (
    <Viewer
      key={file.id}
      file={file}
      name={
        files.length > 1 ? (
          <Select
            label="Resume File"
            value={file.id}
            options={files.map((f) => ({ value: f.id, label: `${f.file_name} (${formatDate(dayOf(f.uploaded_at))})` }))}
            onChange={setPicked}
          />
        ) : (
          <span title={file.file_name}>{file.file_name}</span>
        )
      }
    />
  );
}

function Viewer({ file, name }: { file: ResumeFile; name: React.ReactNode }) {
  const isPdf = file.mime_type === "application/pdf";
  const { opened, error, retry } = usePdf(file, isPdf);
  const [zoom, setZoom] = useState(1);
  const step = (by: number) => setZoom(ZOOMS[ZOOMS.indexOf(zoom) + by]);

  return (
    <section className="pv-doc" aria-label="Resume">
      <div className="tools">
        <div className="name">
          {name}
          {opened && opened.pages.length > 1 ? <small>{plural(opened.pages.length, "page")}</small> : null}
        </div>
        {opened ? (
          <div className="zoom" role="group" aria-label="Zoom">
            <Button variant="ghost" aria-label="Zoom out" title="Zoom Out" disabled={zoom === ZOOMS[0]} onClick={() => step(-1)} className="px-2">
              <ZoomOut className="size-4" />
            </Button>
            <Button variant="ghost" title="Fit to Width" aria-label={`Zoom ${zoom * 100}%. Fit to width`} onClick={() => setZoom(1)} className="w-14 px-0 tabular-nums">
              {zoom * 100}%
            </Button>
            <Button variant="ghost" aria-label="Zoom in" title="Zoom In" disabled={zoom === ZOOMS.at(-1)} onClick={() => step(1)} className="px-2">
              <ZoomIn className="size-4" />
            </Button>
          </div>
        ) : null}
        <a href={resumeUrl(file, true)} download className="pv-link flex shrink-0 items-center gap-1.5">
          <Download className="size-3.5" />
          Download
        </a>
      </div>
      {!isPdf ? (
        <EmptyState title="Preview Not Available" note="Word files cannot be shown here. Download it to read it." />
      ) : opened ? (
        <Pages opened={opened} zoom={zoom} />
      ) : (
        <LoadState error={error} onRetry={retry} />
      )}
    </section>
  );
}

/** Downloads the file once and opens it. */
function usePdf(file: ResumeFile, isPdf: boolean) {
  const [opened, setOpened] = useState<Opened>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const url = resumeUrl(file);

  useEffect(() => {
    if (!isPdf) return;
    const stop = new AbortController();
    let close = () => {};
    const open = async () => {
      const [pdfjs, response] = await Promise.all([loadPdfjs(), fetch(url, { signal: stop.signal })]);
      if (!response.ok) throw new Error(`The resume could not be read: ${response.status}`);
      const data = await response.arrayBuffer();
      if (stop.signal.aborted) return;
      const asset = (folder: string) => new URL(`/pdfjs/${folder}/`, window.location.origin).href;
      const task = pdfjs.getDocument({
        data,
        wasmUrl: asset("wasm"),
        standardFontDataUrl: asset("standard_fonts"),
        cMapUrl: asset("cmaps"),
        iccUrl: asset("iccs"),
      });
      close = () => void task.destroy();
      const pdf = await task.promise;
      const pages = await Promise.all(Array.from({ length: pdf.numPages }, (_, i) => pdf.getPage(i + 1)));
      if (!stop.signal.aborted) setOpened({ pdfjs, pages });
    };
    open().catch((problem) => {
      if (stop.signal.aborted) return;
      console.error(problem);
      setError("The resume could not be shown. Try again, or download it.");
    });
    return () => {
      stop.abort();
      close();
    };
  }, [url, isPdf, attempt]);

  const retry = () => {
    setError(undefined);
    setAttempt(attempt + 1);
  };
  return { opened, error, retry };
}

/** All pages under each other, or in pairs when there is room. This is the only part that scrolls. */
function Pages({ opened: { pdfjs, pages }, zoom }: { opened: Opened; zoom: number }) {
  const box = useRef<HTMLDivElement>(null);
  /** How far down the reader is, from 0 to 1. */
  const place = useRef(0);
  const [room, setRoom] = useState(0);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    // clientWidth is rounded, and half a pixel too much would bring a scrollbar at the bottom
    const measure = () => setRoom(element.clientWidth - 2 * GAP - 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const inPairs = pages.length > 1 && room >= 2 * READABLE + GAP;
  const width = Math.floor(Math.min(WIDEST, inPairs ? (room - GAP) / 2 : room) * zoom);

  // a new size keeps the same lines on the screen
  useLayoutEffect(() => {
    const element = box.current;
    if (element) element.scrollTop = place.current * element.scrollHeight;
  }, [width]);

  return (
    <div
      ref={box}
      className="pages"
      tabIndex={0}
      role="region"
      aria-label="Resume pages"
      onScroll={({ currentTarget: el }) => {
        place.current = el.scrollTop / el.scrollHeight;
      }}
    >
      {room > 0 ? pages.map((page) => <Page key={page.pageNumber} pdfjs={pdfjs} page={page} width={width} />) : null}
    </div>
  );
}

interface Link {
  url: string;
  style: { left: string; top: string; width: string; height: string };
}

/** One page: the picture, text that can be selected on top, and the links of the resume. */
function Page({ pdfjs, page, width }: { pdfjs: Pdfjs; page: PDFPageProxy; width: number }) {
  const sheet = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [links, setLinks] = useState<Link[]>([]);
  const size = page.getViewport({ scale: 1 });
  const scale = width / size.width;

  // long files are drawn as the reader gets to them
  useEffect(() => {
    const element = sheet.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "800px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // the last picture is stretched until the new one is ready, so resizing never blinks
  useEffect(() => {
    if (!near) return;
    let stop = () => {};
    const draw = () => {
      const viewport = page.getViewport({ scale: scale * Math.min(window.devicePixelRatio || 1, 3) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const task = page.render({ canvas, viewport });
      stop = () => task.cancel();
      task.promise.then(
        () => picture.current?.replaceChildren(canvas),
        (problem) => {
          if (!(problem instanceof pdfjs.RenderingCancelledException)) console.error(problem);
        },
      );
    };
    const timer = window.setTimeout(draw, picture.current?.firstChild ? 150 : 0);
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [pdfjs, page, near, scale]);

  // both follow the size of the page through CSS, so once is enough
  useEffect(() => {
    const container = text.current;
    if (!near || !container) return;
    let gone = false;
    const viewport = page.getViewport({ scale: 1 });
    const layer = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container, viewport });
    // without it the page can still be read
    layer.render().catch(() => {});
    page.getAnnotations().then(
      (found) => {
        if (gone) return;
        setLinks(
          found
            .filter((a) => a.subtype === "Link" && a.url)
            .map((a) => {
              const [x1, y1] = viewport.convertToViewportPoint(a.rect[0], a.rect[1]);
              const [x2, y2] = viewport.convertToViewportPoint(a.rect[2], a.rect[3]);
              const part = (value: number, of: number) => `${(value / of) * 100}%`;
              return {
                url: a.url,
                style: {
                  left: part(Math.min(x1, x2), viewport.width),
                  top: part(Math.min(y1, y2), viewport.height),
                  width: part(Math.abs(x2 - x1), viewport.width),
                  height: part(Math.abs(y2 - y1), viewport.height),
                },
              };
            }),
        );
      },
      () => {},
    );
    return () => {
      gone = true;
      layer.cancel();
      container.replaceChildren();
    };
  }, [pdfjs, page, near]);

  return (
    <div ref={sheet} className="sheet" style={{ width, height: Math.round(size.height * scale), "--total-scale-factor": scale } as object}>
      <div ref={picture} className="picture" aria-hidden />
      <div ref={text} className="text" />
      {links.map((link, i) => (
        <a key={i} href={link.url} style={link.style} title={link.url} aria-label={link.url} target="_blank" rel="noopener noreferrer" />
      ))}
    </div>
  );
}
