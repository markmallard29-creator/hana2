import { config } from "@/lib/config";
import { grotesk, mono, privacyUrl } from "@/lib/georisk";

/** GeoRisk's own look around its pages: fonts, header with the mark, and the footer. */
export function GeoRiskShell({ home, nav, children }: { home: string; nav?: React.ReactNode; children: React.ReactNode }) {
  const privacy = privacyUrl();
  return (
    <div className="min-h-screen bg-[#0B1220] text-[#E6EAF1]" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap"
        precedence="default"
      />
      <header className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-8 py-6">
        <a href={home} className="flex items-center gap-3 text-[#E6EAF1] no-underline">
          <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" fill="none" stroke="#F5A524" strokeWidth="1.6">
            <circle cx="14" cy="14" r="12" />
            <circle cx="14" cy="14" r="6.5" />
            <path d="M14 2v24M2 14h24" />
            <circle cx="19" cy="9.5" r="1.8" fill="#F5A524" stroke="none" />
          </svg>
          <span className="text-[22px] font-bold tracking-[0.06em]" style={grotesk}>
            GEORISK
          </span>
          <span className="text-xs text-[#9AA6B8]" style={mono}>
            by HANA
          </span>
        </a>
        {nav && <nav className="flex flex-wrap items-center gap-5 text-sm">{nav}</nav>}
      </header>
      {children}
      <footer className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-4 px-8 py-8 text-[13px] leading-relaxed text-[#9AA6B8]">
        <span>GeoRisk is produced with HANA and delivered by beehiiv. HANA News Ltd, part of Mathison AI. Sutherland House, Clifton Park, Bristol BS8 3BP.</span>
        <span className="flex gap-[18px]">
          <a href={privacy} className="text-[#F5A524] hover:text-[#FFC861]">
            Privacy
          </a>
          <a href={config.appUrl} className="text-[#F5A524] hover:text-[#FFC861]">
            About HANA
          </a>
        </span>
      </footer>
    </div>
  );
}
