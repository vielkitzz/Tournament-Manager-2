import { describe, it, expect } from "vitest";
import { copyHeadStyles } from "@/lib/screenshotUtils";

describe("screenshot styles", () => {
  it("keeps malicious font names as stylesheet text, not executable markup", () => {
    const source = document.createElement("style");
    source.textContent = '@font-face {font-family: "</style><script>window.compromised=true</script><img onerror=alert(1)>"}';
    document.head.appendChild(source);
    const target = document.implementation.createHTMLDocument("capture");
    try {
      copyHeadStyles(target);
      expect(target.querySelectorAll("script,img")).toHaveLength(0);
      expect(Array.from(target.querySelectorAll("style")).some(s => s.textContent === source.textContent)).toBe(true);
    } finally { source.remove(); }
  });
  it("copies a stylesheet URL without interpreting quotes as HTML", () => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.setAttribute("href", '/font.css?x=" onload="alert(1)');
    document.head.appendChild(link);
    const target = document.implementation.createHTMLDocument("capture");
    try {
      copyHeadStyles(target);
      const copied = Array.from(target.querySelectorAll("link")).find(l => l.href === link.href);
      expect(copied).toBeDefined();
      expect(copied?.hasAttribute("onload")).toBe(false);
    } finally { link.remove(); }
  });
});
