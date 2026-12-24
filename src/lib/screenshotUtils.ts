import { toPng } from "html-to-image";
import { toast } from "sonner";
import {
  DEFAULT_PHOTO_MODE,
  PhotoModeSettings,
  paletteCss,
  contrastCss,
  photoBackground,
  hexToHslTriplet,
  photoLayoutWidth,
} from "@/lib/photoMode";

function escapeHtml(v: string) {
  return v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
}

export function copyHeadStyles(target: Document): void {
  document.querySelectorAll('link[rel="stylesheet"]').forEach((source) => {
    const link = target.createElement("link");
    link.rel = "stylesheet";
    link.href = (source as HTMLLinkElement).href;
    target.head.appendChild(link);
  });
  document.querySelectorAll("style").forEach((source) => {
    const style = target.createElement("style");
    style.textContent = source.textContent || "";
    target.head.appendChild(style);
  });
}

/**
 * Design tokens read explicitly: Safari/iOS (and older Chrome) do NOT enumerate
 * custom properties in getComputedStyle, so relying only on the index-based loop
 * silently dropped the theme and the capture fell back to the light defaults
 * (white cards + light text = unreadable screenshots).
 */
const TOKENS = [
  "background", "foreground", "card", "card-foreground", "popover", "popover-foreground",
  "primary", "primary-foreground", "secondary", "secondary-foreground", "muted", "muted-foreground",
  "accent", "accent-foreground", "destructive", "destructive-foreground", "border", "input", "ring",
  "radius", "warning", "warning-foreground", "success", "info", "highlight",
  "sidebar-background", "sidebar-foreground", "sidebar-primary", "sidebar-primary-foreground",
  "sidebar-accent", "sidebar-accent-foreground", "sidebar-border", "sidebar-ring",
  "gradient-card", "shadow-glow", "shadow-card", "font-sans", "font-heading",
  "rating-excellent", "rating-great", "rating-good", "rating-average", "rating-low", "rating-poor", "rating-none",
  "result-win", "result-draw", "result-loss", "card-yellow", "card-red", "status-foreground",
];

function inlineVars(source: HTMLElement): string {
  const grab = (el: Element) => {
    const cs = getComputedStyle(el);
    const seen = new Set<string>();
    const out: string[] = [];
    for (let i = 0; i < cs.length; i++) {
      const p = cs[i];
      if (p.startsWith("--")) {
        seen.add(p);
        out.push(`${p}: ${cs.getPropertyValue(p)};`);
      }
    }
    TOKENS.forEach((t) => {
      const name = `--${t}`;
      if (seen.has(name)) return;
      const v = cs.getPropertyValue(name);
      if (v && v.trim()) out.push(`${name}: ${v.trim()};`);
    });
    return out.join("");
  };
  return `:root{${grab(document.documentElement)}}body{${grab(document.body)}}` + `#capture-root{${grab(source)}}`;
}

async function waitForAssets(doc: Document, timeout = 4000) {
  const imgs = Array.from(doc.images);
  const pending = imgs
    .filter((img) => !img.complete || img.naturalWidth === 0)
    .map(
      (img) =>
        new Promise<void>((res) => {
          img.addEventListener("load", () => res(), { once: true });
          img.addEventListener("error", () => res(), { once: true });
        })
    );
  const fonts = (doc as any).fonts?.ready ? [(doc as any).fonts.ready] : [];
  await Promise.race([
    Promise.all([...pending, ...fonts]),
    new Promise((res) => setTimeout(res, timeout)),
  ]);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
}

async function waitForImage(img: HTMLImageElement, timeout = 5000) {
  if (img.complete && img.naturalWidth > 0) {
    try {
      await img.decode();
    } catch {
      // The browser may reject decode() for an already decoded cached image.
    }
    return;
  }
  await Promise.race([
    new Promise<void>((resolve) => {
      img.addEventListener("load", () => resolve(), { once: true });
      img.addEventListener("error", () => resolve(), { once: true });
    }),
    new Promise<void>((resolve) => setTimeout(resolve, timeout)),
  ]);
}

/**
 * Converts every remote <img> inside the capture clone into a data URL.
 * Without this, cross-origin logos (Supabase Storage) are dropped by
 * html-to-image on mobile Safari/Chrome and shields render empty.
 */
const inlineCache = new Map<string, string>();

const FALLBACK_SHIELD =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V5l8-3 8 3z"/></svg>'
  );

function canvasDataUrl(img: HTMLImageElement): string | null {
  if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) return null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(img, 0, 0);
    return canvas.toDataURL("image/png");
  } catch {
    // A loaded cross-origin image without CORS cannot be read back from canvas.
    return null;
  }
}

async function toDataUrl(url: string): Promise<string | null> {
  if (inlineCache.has(url)) return inlineCache.get(url) ?? null;
  let absoluteUrl: string;
  try {
    absoluteUrl = new URL(url, window.location.href).href;
  } catch {
    return null;
  }
  const candidates = [absoluteUrl];
  const parsed = new URL(absoluteUrl);
  if (parsed.searchParams.has("t")) {
    parsed.searchParams.delete("t");
    candidates.push(parsed.href);
  }

  for (const candidate of candidates) {
    // WebKit occasionally fails a no-store request for an image that is already
    // present in its memory cache. Try both paths before giving up.
    for (const cache of ["force-cache", "no-store"] as RequestCache[]) {
      try {
        const res = await fetch(candidate, { mode: "cors", cache, credentials: "omit" });
        if (!res.ok) continue;
        const blob = await res.blob();
        if (!blob.size || (blob.type && !blob.type.startsWith("image/"))) continue;
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result));
          fr.onerror = () => reject(fr.error);
          fr.readAsDataURL(blob);
        });
        inlineCache.set(url, dataUrl);
        return dataUrl;
      } catch {
        // Continue with the next cache strategy/URL candidate.
      }
    }
  }
  return null;
}

/**
 * Guarantees a rasterizable source for a remote image: tries fetch+FileReader
 * first and, when that is blocked (mobile Safari/CORS/CSP), falls back to
 * loading the file in an off-screen <img> and reading it back from a canvas.
 */
async function resolveImageDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith("data:")) return url;
  const fetched = await toDataUrl(url);
  if (fetched) return fetched;

  for (const useCors of [true, false]) {
    const dataUrl = await new Promise<string | null>((resolve) => {
      const probe = new Image();
      if (useCors) probe.crossOrigin = "anonymous";
      probe.decoding = "sync";
      const done = (value: string | null) => resolve(value);
      probe.onload = () => done(canvasDataUrl(probe));
      probe.onerror = () => done(null);
      setTimeout(() => done(null), 6000);
      probe.src = url;
    });
    if (dataUrl) {
      inlineCache.set(url, dataUrl);
      return dataUrl;
    }
  }
  return null;
}



async function inlineImages(source: HTMLElement, clone: HTMLElement) {
  const sourceImgs = Array.from(source.querySelectorAll("img"));
  const imgs = Array.from(clone.querySelectorAll("img"));
  await Promise.all(
    imgs.map(async (img, index) => {
      const sourceImg = sourceImgs[index];
      const src = sourceImg?.currentSrc || sourceImg?.getAttribute("src") || img.getAttribute("src") || "";
      img.removeAttribute("srcset");
      img.removeAttribute("sizes");
      img.removeAttribute("crossorigin");
      img.loading = "eager";
      img.decoding = "sync";
      if (!src) {
        img.src = FALLBACK_SHIELD;
        img.dataset.photoImageFallback = "true";
        await waitForImage(img);
        return;
      }
      if (src.startsWith("data:")) {
        img.src = src;
        await waitForImage(img);
        return;
      }
      const dataUrl = (sourceImg && canvasDataUrl(sourceImg)) || (await resolveImageDataUrl(src));
      img.src = dataUrl || FALLBACK_SHIELD;
      if (!dataUrl) img.dataset.photoImageFallback = "true";
      await waitForImage(img);
    })
  );
}

type Rgb = { r: number; g: number; b: number };

function hslTokenToRgb(value: string): Rgb | null {
  const match = value.trim().match(/^(-?[\d.]+)(?:deg)?\s+([\d.]+)%\s+([\d.]+)%/);
  if (!match) return null;
  const h = ((Number(match[1]) % 360) + 360) % 360;
  const s = Math.min(100, Math.max(0, Number(match[2]))) / 100;
  const l = Math.min(100, Math.max(0, Number(match[3]))) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

function relativeLuminance(rgb: Rgb): number {
  const linear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b);
}

function contrastRatio(a: string, b: string): number {
  const rgbA = hslTokenToRgb(a);
  const rgbB = hslTokenToRgb(b);
  if (!rgbA || !rgbB) return 1;
  const light = Math.max(relativeLuminance(rgbA), relativeLuminance(rgbB));
  const dark = Math.min(relativeLuminance(rgbA), relativeLuminance(rgbB));
  return (light + 0.05) / (dark + 0.05);
}

function readableOn(surface: string, preferred: string, minimum = 4.5): string {
  if (contrastRatio(surface, preferred) >= minimum) return preferred;
  const dark = "222 47% 8%";
  const light = "0 0% 100%";
  return contrastRatio(surface, dark) >= contrastRatio(surface, light) ? dark : light;
}

function resolvedThemeCss(source: HTMLElement, photo: PhotoModeSettings): string {
  const sourceStyle = getComputedStyle(source);
  const rootStyle = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) =>
    sourceStyle.getPropertyValue(`--${name}`).trim() ||
    rootStyle.getPropertyValue(`--${name}`).trim() ||
    fallback;
  const custom = photo.palette === "custom";
  const selectedBackground = custom ? hexToHslTriplet(photo.bg) : read("background", "222 47% 8%");
  const selectedText = custom ? hexToHslTriplet(photo.text) : read("foreground", "0 0% 100%");
  const selectedCard = custom ? hexToHslTriplet(photo.surface) : read("card", "222 40% 12%");
  const values: Record<string, string> = {
    background: selectedBackground,
    foreground: selectedText,
    card: selectedCard,
    "card-foreground": custom ? selectedText : read("card-foreground", selectedText),
    secondary: custom ? selectedCard : read("secondary", "222 35% 15%"),
    "secondary-foreground": custom ? selectedText : read("secondary-foreground", selectedText),
    muted: read("muted", "222 30% 14%"),
    "muted-foreground": read("muted-foreground", "222 15% 70%"),
    primary: custom ? hexToHslTriplet(photo.accent) : read("primary", "217 91% 60%"),
    "primary-foreground": read("primary-foreground", "222 47% 8%"),
    border: read("border", "222 25% 24%"),
  };
  values.foreground = readableOn(values.background, values.foreground);
  values["card-foreground"] = readableOn(values.card, values["card-foreground"]);
  values["secondary-foreground"] = readableOn(values.secondary, values["secondary-foreground"]);
  values["primary-foreground"] = readableOn(values.primary, values["primary-foreground"]);
  const cardMuted = readableOn(values.card, values["muted-foreground"]);
  const secondaryMuted = readableOn(values.secondary, values["muted-foreground"]);
  return `#capture-root,#capture-root *{${Object.entries(values).map(([key, value]) => `--${key}:${value};`).join("")}--photo-card-muted:${cardMuted};--photo-secondary-muted:${secondaryMuted};}`;
}

/**
 * Renders a clone of the element inside an off-screen iframe with a desktop-sized
 * viewport, so responsive (mobile) layouts don't clip or hide content in the export.
 */
async function renderInDesktopFrame(
  element: HTMLElement,
  padding: number,
  bgColor: string,
  bodyStyle: CSSStyleDeclaration,
  photo: PhotoModeSettings
) {
  const scale = Math.min(2, Math.max(0.8, photo.scale || 1));
  const targetWidth = Math.min(6000, Math.max(560, Math.round(photo.width)));
  // The zoom must make the CONTENT bigger relative to the exported image, not the
  // image bigger. So the clone is laid out at `target / zoom` and then scaled back up
  // by the same factor: the final PNG keeps the chosen width while every element
  // (fonts, shields, hardcoded px sizes) really grows.
  const width = photoLayoutWidth(photo);
  const layout = photo.layout;
  const fixedFrame = layout !== "bracket";

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = `position:fixed;left:-10000px;top:0;border:0;width:${width}px;height:${Math.max(
    600,
    element.scrollHeight + 200
  )}px;`;

  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument;
    if (!doc) throw new Error("Não foi possível preparar o modo foto");
    const themeClass = document.documentElement.className;
    const themeAttr = document.documentElement.getAttribute("data-theme") || "";
    const hasBgImage =
      photo.palette !== "custom" && bodyStyle.backgroundImage && bodyStyle.backgroundImage !== "none";

    doc.open();
    doc.write('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><div id="capture-root"></div></body></html>');
    doc.close();
    doc.documentElement.className = themeClass;
    doc.documentElement.setAttribute("data-theme", themeAttr);
    copyHeadStyles(doc);
    const captureStyle = doc.createElement("style");
    captureStyle.textContent = `${inlineVars(element)}
${paletteCss(photo)}
 ${resolvedThemeCss(element, photo)}
${contrastCss(photo)}
 html,body{margin:0;padding:0;background:${bgColor} !important;}
 #capture-root{display:block;box-sizing:border-box;width:max-content;padding:${padding}px;background:${bgColor} !important;color:hsl(var(--foreground));${
      hasBgImage
        ? `background-image:${bodyStyle.backgroundImage};background-size:${bodyStyle.backgroundSize};background-position:${bodyStyle.backgroundPosition};background-repeat:${bodyStyle.backgroundRepeat};`
        : ""
    }}
#capture-scaler{transform-origin:top left;transform:scale(${scale});}
/* Shrink-to-fit: forcing the frame width here padded narrow content (rounds,
   tables) with big empty bands, which made the text look tiny in the export. */
#capture-content{box-sizing:border-box;width:${fixedFrame ? `${width}px` : "max-content"};min-width:0;max-width:none;}

 #capture-root *{max-height:none !important;}
 #capture-root{background-color:hsl(var(--background)) !important;color:hsl(var(--foreground)) !important;}
 #capture-root .surface-card:not([data-team-tint]),#capture-root .bg-card:not([data-team-tint]),#capture-root [class*="bg-card/"]:not([data-team-tint]){background-image:none !important;background-color:hsl(var(--card)) !important;color:hsl(var(--card-foreground)) !important;}
 #capture-root [data-team-tint="true"]{background-color:hsl(var(--card)) !important;color:hsl(var(--foreground)) !important;}
 #capture-root [data-team-tint="true"] .text-foreground{color:hsl(var(--foreground)) !important;}
 #capture-root [data-team-tint="true"] .text-muted-foreground,#capture-root [data-team-tint="true"] [class*="text-muted-foreground/"]{color:hsl(var(--photo-card-muted)) !important;}
 #capture-root .surface-card .text-foreground,#capture-root .bg-card .text-foreground,#capture-root [class*="bg-card/"] .text-foreground{color:hsl(var(--card-foreground)) !important;}
 #capture-root .surface-card .text-muted-foreground,#capture-root .bg-card .text-muted-foreground,#capture-root .bg-card [class*="text-muted-foreground/"],#capture-root [class*="bg-card/"] .text-muted-foreground,#capture-root [class*="bg-card/"] [class*="text-muted-foreground/"]{color:hsl(var(--photo-card-muted)) !important;}
 #capture-root .surface-item:not([data-team-tint]),#capture-root .bg-secondary:not([data-team-tint]),#capture-root [class*="bg-secondary/"]:not([data-team-tint]){background-image:none !important;background-color:hsl(var(--secondary)) !important;color:hsl(var(--secondary-foreground)) !important;}
 #capture-root .surface-item .text-muted-foreground,#capture-root .bg-secondary .text-muted-foreground,#capture-root [class*="bg-secondary/"] .text-muted-foreground{color:hsl(var(--photo-secondary-muted)) !important;}
 #capture-root button{background-color:transparent;color:inherit;}
 #capture-root [data-photo-match="true"]{background-image:none !important;background-color:hsl(var(--card)) !important;color:hsl(var(--card-foreground)) !important;}
 #capture-root [data-photo-match="true"] button{background-color:transparent !important;color:inherit !important;}
 #capture-root [data-photo-match="true"] .text-foreground{color:hsl(var(--card-foreground)) !important;}
 #capture-root [data-photo-match="true"] .text-muted-foreground,#capture-root [data-photo-match="true"] [class*="text-muted-foreground/"]{color:hsl(var(--photo-card-muted)) !important;}
 #capture-root img{visibility:visible !important;opacity:1 !important;object-fit:contain !important;}
 #capture-root img[data-photo-image-fallback="true"]{color:hsl(var(--muted-foreground));padding:2px;}
 #capture-root [data-screenshot-ignore="true"]{display:none !important;}
 #capture-root [data-photo-control="true"]{display:none !important;}
 #capture-root [data-photo-expand="true"]{display:block !important;height:auto !important;max-height:none !important;overflow:visible !important;opacity:1 !important;}
  #capture-root [data-photo-layout="bracket"] [data-photo-stage="true"]{width:210px !important;}
  #capture-root [data-photo-layout="bracket"] [data-photo-match="true"]{width:190px !important;}
  #capture-root [data-photo-layout="bracket"] [data-photo-connector="true"]{width:30px !important;}
  #capture-root [data-photo-layout="bracket"] [data-photo-champion="true"]{width:230px !important;min-width:230px !important;flex:0 0 auto !important;}
 #capture-root [data-photo-match="true"] .truncate{overflow:visible !important;text-overflow:clip !important;}
 #capture-root [data-photo-champion="true"] *{word-break:normal !important;overflow-wrap:break-word !important;white-space:normal !important;writing-mode:horizontal-tb !important;}
 #capture-root [data-photo-champion="true"] > div{width:100% !important;}
 /* Rounds: shrink each match row to its content and center the whole block,
    removing the wide empty bands caused by w-full rows + flex-1 sides. */
  #capture-root [data-photo-layout="rounds"]{display:flex !important;flex-direction:column !important;align-items:stretch !important;width:100% !important;margin:0 auto !important;}
 #capture-root [data-photo-layout="rounds"] > *{width:100% !important;}
 #capture-root [data-photo-layout="rounds"] [data-photo-match="true"]{width:100% !important;min-width:0 !important;}
 #capture-root [data-photo-layout="rounds"] [data-photo-side="home"]{flex:0 0 auto !important;justify-content:flex-end !important;}
 #capture-root [data-photo-layout="rounds"] [data-photo-side="away"]{flex:0 0 auto !important;}
 #capture-root [data-photo-layout="rounds"] [data-photo-side] span{max-width:none !important;overflow:visible !important;text-overflow:clip !important;white-space:nowrap !important;}
 #capture-root [data-photo-layout="rounds"] [data-photo-row="true"]{justify-content:center !important;}
  #capture-root [data-photo-layout="table"],#capture-root [data-photo-layout="stats"],#capture-root [data-photo-layout="gallery"]{box-sizing:border-box;width:100% !important;min-width:0 !important;}
  #capture-root [data-photo-layout="gallery"] [data-photo-years="true"]{display:flex !important;flex-wrap:wrap !important;justify-content:flex-end !important;white-space:normal !important;max-width:42% !important;overflow:visible !important;line-height:1.35 !important;}
  #capture-root [data-photo-layout="match"]{position:static !important;inset:auto !important;display:block !important;box-sizing:border-box;width:100% !important;min-width:0 !important;max-width:100% !important;overflow:visible !important;}
  #capture-root [data-photo-layout="match"] [data-photo-goals="true"]{display:block !important;height:auto !important;max-height:none !important;overflow:visible !important;}
  #capture-root [data-photo-layout="match"] .truncate{white-space:normal !important;overflow:visible !important;text-overflow:clip !important;}

#photo-header{display:flex;align-items:center;gap:0.9rem;margin-bottom:1.4rem;padding-bottom:1rem;border-bottom:2px solid hsl(var(--primary));}
#photo-header .bar{width:0.35rem;align-self:stretch;min-height:2.6rem;border-radius:999px;background:hsl(var(--primary));}
#photo-header .photo-logo{width:2.9rem;height:2.9rem;object-fit:contain;flex:0 0 auto;}
#photo-header h1{margin:0;font-size:1.65rem;line-height:1.15;font-weight:800;letter-spacing:-0.02em;color:hsl(var(--foreground));}
#photo-header p{margin:0.25rem 0 0;font-size:0.95rem;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:hsl(var(--primary));}
`;
    doc.head.appendChild(captureStyle);

    const root = doc.getElementById("capture-root");
    if (!root) throw new Error("Área de captura não encontrada");
    const scaler = doc.createElement("div");
    scaler.id = "capture-scaler";
    const content = doc.createElement("div");
    content.id = "capture-content";
    scaler.appendChild(content);
    const headerLogo =
      photo.logoMode === "none"
        ? ""
        : (photo.logoMode === "custom" ? photo.logoUrl : photo.logo) || "";
    if (photo.showHeader && (photo.title || photo.subtitle || headerLogo)) {
      const header = doc.createElement("div");
      header.id = "photo-header";
      const inlinedLogo = headerLogo ? (await resolveImageDataUrl(headerLogo)) || "" : "";
      header.innerHTML = `${
        inlinedLogo ? `<img class="photo-logo" src="${escapeHtml(inlinedLogo)}" alt="" />` : ""
      }<span class="bar"></span><div><h1>${escapeHtml(photo.title || "")}</h1>${
        photo.subtitle ? `<p>${escapeHtml(photo.subtitle)}</p>` : ""
      }</div>`;
      content.appendChild(header);
    }

    const clone = element.cloneNode(true) as HTMLElement;
    clone.style.overflow = "visible";
    clone.style.maxHeight = "none";
    clone.style.maxWidth = "none";
    // Brackets keep their intrinsic horizontal canvas; all other modes occupy a
    // stable layout viewport so zoom changes their visible information density.
    clone.style.width = fixedFrame ? "100%" : "max-content";
    clone.style.minWidth = "0";
    content.appendChild(clone);
    root.appendChild(scaler);

    // Embed remote logos before rasterizing (fixes missing shields on mobile)
    await inlineImages(element, clone);

    // Mirror scroll positions away and let layout settle
    await waitForAssets(doc);

    // Readability floor relative to the layout width (not a fixed 12px): wide
    // captures need proportionally bigger text to stay legible on a phone.
    const measuredWidth = Math.max(320, width);
    const minFont = Math.min(20, Math.max(12, measuredWidth / 85));

    root.querySelectorAll<HTMLElement>("*").forEach((el) => {
      const fs = parseFloat(doc.defaultView?.getComputedStyle(el).fontSize || "0");
      if (fs > 0 && fs < minFont) el.style.fontSize = `${minFont.toFixed(1)}px`;
    });
    await new Promise((r) => requestAnimationFrame(r));

    // Measure in unscaled layout coordinates. getBoundingClientRect() below is
    // divided by `scale`; multiplying transformed bounds again was the source of
    // the inverse/double zoom and oversized empty canvases.
    const measure = () => {
      const base = content.getBoundingClientRect();
      let right = fixedFrame ? width : base.width / scale;
      let bottom = base.height / scale;
      // "Ink" right edge: ignores hairlines/dividers and stretched empty wrappers,
      // so the frame is trimmed to where real information actually ends.
      let ink = 0;
      content.querySelectorAll<HTMLElement>("*").forEach((el) => {
        const cs = doc.defaultView?.getComputedStyle(el);
        if (!cs || cs.display === "none" || cs.visibility === "hidden") return;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return;
        const localRight = (r.right - base.left) / scale;
        const localBottom = (r.bottom - base.top) / scale;
        right = Math.max(right, localRight);
        bottom = Math.max(bottom, localBottom);

        const thin = r.height <= 2 || r.width <= 2;
        if (thin) return;
        const bg = cs.backgroundColor || "";
        const paintedBg = !!bg && bg !== "transparent" && !/rgba\(\s*0,\s*0,\s*0,\s*0\s*\)/.test(bg);
        const leaf = el.childElementCount === 0;
        const tag = el.tagName.toLowerCase();
        const hasInk =
          paintedBg ||
          tag === "img" ||
          tag === "svg" ||
          (leaf && (el.textContent || "").trim().length > 0);
        if (hasInk) ink = Math.max(ink, localRight);
      });
      const full = Math.ceil(Math.max(right, content.scrollWidth));
      const inkW = Math.ceil(ink) + 2;
      const trimmed = inkW >= 160 && inkW < full ? inkW : full;
      return {
        // Fixed modes deliberately retain the configured output width. Intrinsic
        // layouts (bracket) may trim only when the ink measurement is plausible,
        // but never below the layout width — trimming below it made a higher zoom
        // produce a NARROWER image, which reads as an inverted zoom on mobile.
        w: fixedFrame ? width : Math.max(width, trimmed),
        h: Math.ceil(Math.max(bottom, content.scrollHeight)),
      };
    };


    let size = measure();
    scaler.style.width = `${Math.ceil(size.w * scale)}px`;
    scaler.style.height = `${Math.ceil(size.h * scale)}px`;
    iframe.style.width = `${Math.ceil(size.w * scale) + padding * 2 + 80}px`;
    iframe.style.height = `${Math.ceil(size.h * scale) + padding * 2 + 80}px`;
    await new Promise((r) => requestAnimationFrame(r));

    // Second pass: the resize above can reflow wrapped content (long lists),
    // so re-measure before rasterizing to avoid a cut at the bottom/right.
    const second = measure();
    size = { w: fixedFrame ? width : Math.max(size.w, second.w), h: Math.max(size.h, second.h) };
    scaler.style.width = `${Math.ceil(size.w * scale)}px`;
    scaler.style.height = `${Math.ceil(size.h * scale)}px`;

    const w = Math.ceil(size.w * scale + padding * 2);
    const h = Math.ceil(size.h * scale + padding * 2);
    iframe.style.height = `${h + 40}px`;
    iframe.style.width = `${w + 40}px`;
    await new Promise((r) => requestAnimationFrame(r));

    // The pixel budget only caps EXTRA sharpness — it must never render below 1x,
    // otherwise a higher zoom produced a downscaled (blurrier/smaller) image.
    const budget = photo.maxPixels || DEFAULT_PHOTO_MODE.maxPixels;
    let ratio = Math.min(2, Math.max(1, Math.sqrt(budget / Math.max(1, w * h))));

    // Mobile Safari/Chrome refuse canvases above ~16.7 MP (and ~4096 px per side
    // on older iPhones): without this cap the capture silently returned a blank
    // or white PNG on phones.
    const mobileLike =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(pointer: coarse)").matches || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));
    if (mobileLike) {
      const maxSide = 4096;
      const maxArea = 12_000_000;
      ratio = Math.min(ratio, maxSide / Math.max(w, h), Math.sqrt(maxArea / Math.max(1, w * h)));
      ratio = Math.max(0.6, ratio);
    }

    const render = () =>
      toPng(root as HTMLElement, {
        backgroundColor: hasBgImage ? undefined : bgColor,
        cacheBust: false,
        pixelRatio: ratio,
        width: w,
        height: h,
        skipFonts: true,
      });

    // WebKit frequently returns an empty raster on the first pass (images decoded
    // late inside the iframe). One retry makes the mobile capture reliable.
    let dataUrl = await render();
    if (!dataUrl || dataUrl.length < 8000) {
      await new Promise((r) => setTimeout(r, 120));
      dataUrl = await render();
    }
    if (!dataUrl || dataUrl.length < 2000) throw new Error("Captura vazia");
    return dataUrl;
  } finally {
    iframe.remove();
  }
}

/** Renders the element and returns the resulting PNG data URL. */
export async function captureScreenshotDataUrl(
  element: HTMLElement,
  photoSettings?: Partial<PhotoModeSettings>
): Promise<string> {
  const photo: PhotoModeSettings = { ...DEFAULT_PHOTO_MODE, ...(photoSettings || {}) };
  const rootStyle = getComputedStyle(document.documentElement);
  const rawBg = rootStyle.getPropertyValue("--background").trim();
  const bodyStyle = getComputedStyle(document.body);
  const bodyBg = bodyStyle.backgroundColor;
  const themeBg = bodyBg && bodyBg !== "rgba(0, 0, 0, 0)" && bodyBg !== "transparent"
    ? bodyBg
    : rawBg
      ? `hsl(${rawBg})`
      : "#0a0a0a";
  const bgColor = photoBackground(photo, themeBg);
  // Constant, slim frame: multiplying the padding by the zoom only added empty margin.
  const padding = Math.max(16, Math.round(photo.padding ?? 32));


  try {
    return await renderInDesktopFrame(element, padding, bgColor, bodyStyle, photo);
  } catch (frameErr) {
    console.warn("Desktop frame capture failed, falling back to inline capture:", frameErr);
    return await captureInline(element, padding, bgColor, bodyStyle);
  }
}

/** Copies a PNG data URL to the clipboard, falling back to a download. */
export async function copyOrDownload(dataUrl: string, filename: string) {
  try {
    const blobPromise = fetch(dataUrl).then((r) => r.blob());
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blobPromise })]);
      toast.success("Imagem copiada para a área de transferência!");
      return;
    }
    throw new Error("Clipboard API indisponível");
  } catch (err) {
    console.warn("Clipboard copy failed, falling back to download:", err);
    downloadDataUrl(dataUrl, filename);
  }
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  link.click();
  toast.success("Imagem salva com sucesso!");
}

export async function captureScreenshot(element: HTMLElement, filename: string = "screenshot.png") {
  try {
    toast.info("Capturando imagem...");
    const dataUrl = await captureScreenshotDataUrl(element);
    await copyOrDownload(dataUrl, filename);
  } catch (err) {
    console.error("Screenshot error:", err);
    const message = err instanceof Error ? err.message : String(err);
    toast.error(`Erro ao capturar imagem: ${message.slice(0, 120)}`);
  }
}

/** Legacy in-place capture, used only if the isolated frame fails. */
async function captureInline(element: HTMLElement, padding: number, bgColor: string, bodyStyle: CSSStyleDeclaration) {
  const original = {
    overflow: element.style.overflow,
    maxHeight: element.style.maxHeight,
    maxWidth: element.style.maxWidth,
    width: element.style.width,
  };

  const scrollableChildren: { el: HTMLElement; overflow: string; maxHeight: string }[] = [];
  element.querySelectorAll("*").forEach((child) => {
    const el = child as HTMLElement;
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(`${style.overflow}${style.overflowX}${style.overflowY}`)) {
      scrollableChildren.push({ el, overflow: el.style.overflow, maxHeight: el.style.maxHeight });
      el.style.overflow = "visible";
      el.style.maxHeight = "none";
    }
  });

  element.style.overflow = "visible";
  element.style.maxHeight = "none";
  element.style.maxWidth = "none";
  await new Promise((r) => requestAnimationFrame(r));

  const captureWidth = element.scrollWidth;
  const captureHeight = element.scrollHeight;
  const hasBgImage = bodyStyle.backgroundImage && bodyStyle.backgroundImage !== "none";

  try {
    return await toPng(element, {
      backgroundColor: hasBgImage ? undefined : bgColor,
      cacheBust: true,
      pixelRatio: 2,
      width: captureWidth + padding * 2,
      height: captureHeight + padding * 2,
      skipFonts: true,
      filter: (node) =>
        !(node instanceof HTMLElement) ||
        (node.dataset?.screenshotIgnore !== "true" && node.dataset?.photoControl !== "true"),
      style: {
        overflow: "visible",
        maxHeight: "none",
        maxWidth: "none",
        padding: `${padding}px`,
        ...(hasBgImage && {
          backgroundImage: bodyStyle.backgroundImage,
          backgroundSize: bodyStyle.backgroundSize,
          backgroundPosition: bodyStyle.backgroundPosition,
          backgroundRepeat: bodyStyle.backgroundRepeat,
          backgroundColor: bgColor,
        }),
      },
    });
  } finally {
    element.style.overflow = original.overflow;
    element.style.maxHeight = original.maxHeight;
    element.style.maxWidth = original.maxWidth;
    element.style.width = original.width;
    scrollableChildren.forEach(({ el, overflow, maxHeight }) => {
      el.style.overflow = overflow;
      el.style.maxHeight = maxHeight;
    });
  }
}
