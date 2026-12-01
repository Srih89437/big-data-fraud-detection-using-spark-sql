// Technical Specs & Methodology — Neoconda Specs/About Dark Telemetry Layout

import { AlertCircle, MapPin, Terminal, Database, ShieldCheck, BookOpen } from 'lucide-react';

export function Methodology() {
  return (
    <article className="section-container about-data-page">
      <header className="section-hero">
        <div className="hero-title-block">
          <div className="telemetry-tag-row">
            <span className="live-pulse-badge">
              <span>TECHNICAL SPECS // METHODOLOGY</span>
            </span>
          </div>
          <h1 className="hero-title">Spark SQL Pipeline &amp; Data Methodology</h1>
          <p className="hero-desc">
            What these figures include, how Apache Spark SQL processes them, and key analytical caveats.
          </p>
        </div>
      </header>

      <section className="methodology-alert-banner v2-card" aria-labelledby="registered-cases-title">
        <AlertCircle size={22} aria-hidden="true" />
        <div>
          <strong id="registered-cases-title">Registered FIR counts — not population-adjusted crime rates.</strong>
          <p>
            Counts are police-registered First Information Reports (FIRs) and are not normalized per lakh population. Higher totals can reflect stronger cyber-reporting infrastructure rather than higher victimization risk.
          </p>
        </div>
      </section>

      {/* Numbered Methodological Rules (Video 1 style) */}
      <div className="method-numbered-grid">
        <div className="method-rule-card v2-card">
          <span className="feature-num">01</span>
          <div>
            <h3>Official Source &amp; Period</h3>
            <p>
              Covers all 28 States and 8 Union Territories across calendar years 2020–2024 (180 observations). Sourced from <em>Crime in India</em>, released via Press Information Bureau on 21 July 2026.{' '}
              <a
                href="https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287039&lang=1&reg=3"
                target="_blank"
                rel="noreferrer"
              >
                Read official PIB release ↗
              </a>
            </p>
          </div>
        </div>

        <div className="method-rule-card v2-card">
          <span className="feature-num">02</span>
          <div>
            <h3>Apache Spark SQL Architecture</h3>
            <p>
              Powered by PySpark 4.0.1 running locally via FastAPI. The <code>state_cyber_crimes</code> view executes Catalyst SQL aggregations, YoY velocity ratios, 5-year CAGR, and national share computations with a 60-second TTL cache.
            </p>
          </div>
        </div>

        <div className="method-rule-card v2-card">
          <span className="feature-num">03</span>
          <div>
            <h3>Geospatial Boundaries &amp; Projection</h3>
            <p>
              3D India map boundaries use Lambert Conic Conformal projection (parallels 12.5°N, 32.0°N) with polylabel interior anchors.{' '}
              <span className="about-boundary-inline">
                <MapPin size={13} aria-hidden="true" /> Map data: geoBoundaries India ADM1 (CC BY 2.5 IN) — for analytical orientation only, not a legal claim.
              </span>
            </p>
          </div>
        </div>

        <div className="method-rule-card v2-card">
          <span className="feature-num">04</span>
          <div>
            <h3>Dataset Studio Isolation</h3>
            <p>
              Custom fraud/transaction CSV/JSON files uploaded in Dataset Studio are profiled and queried independently of the official 2020–2024 statewise reference tables.
            </p>
          </div>
        </div>
      </div>

      {/* Technical Specification Matrix (Video 1 Specs style) */}
      <div className="specs-grid method-specs-grid">
        <div className="spec-category v2-card">
          <h3 className="spec-cat-title"><Terminal size={14} /> Compute &amp; API</h3>
          <div className="spec-items">
            <div className="spec-row"><span className="spec-label">Engine</span><span className="spec-value">Apache Spark 4.0.1</span></div>
            <div className="spec-row"><span className="spec-label">Backend</span><span className="spec-value">FastAPI + Uvicorn</span></div>
            <div className="spec-row"><span className="spec-label">Cache TTL</span><span className="spec-value">60s In-Memory</span></div>
            <div className="spec-row"><span className="spec-label">Health Probe</span><span className="spec-value">/api/health</span></div>
          </div>
        </div>

        <div className="spec-category v2-card">
          <h3 className="spec-cat-title"><Database size={14} /> Statistical Rules</h3>
          <div className="spec-items">
            <div className="spec-row"><span className="spec-label">YoY Velocity</span><span className="spec-value">(Yt − Yt−1) / Yt−1</span></div>
            <div className="spec-row"><span className="spec-label">5-Yr CAGR</span><span className="spec-value">(Y24 / Y20)^(1/4) − 1</span></div>
            <div className="spec-row"><span className="spec-label">Zero Baselines</span><span className="spec-value">Null-safe (no 0/0)</span></div>
            <div className="spec-row"><span className="spec-label">CSV Security</span><span className="spec-value">BOM + Formula Guard</span></div>
          </div>
        </div>

        <div className="spec-category v2-card">
          <h3 className="spec-cat-title"><ShieldCheck size={14} /> Data Limitations</h3>
          <div className="spec-items">
            <div className="spec-row"><span className="spec-label">Scope</span><span className="spec-value">Registered FIRs only</span></div>
            <div className="spec-row"><span className="spec-label">Unreported Crime</span><span className="spec-value">Not captured</span></div>
            <div className="spec-row"><span className="spec-label">Population Norm</span><span className="spec-value">Raw counts shown</span></div>
            <div className="spec-row"><span className="spec-label">Zero Cells</span><span className="spec-value">Genuine reported 0s</span></div>
          </div>
        </div>

        <div className="spec-category v2-card">
          <h3 className="spec-cat-title"><BookOpen size={14} /> Client Stack</h3>
          <div className="spec-items">
            <div className="spec-row"><span className="spec-label">UI Framework</span><span className="spec-value">React 18 + TypeScript</span></div>
            <div className="spec-row"><span className="spec-label">3D WebGL</span><span className="spec-value">Three.js + R3F</span></div>
            <div className="spec-row"><span className="spec-label">2D Charts</span><span className="spec-value">Recharts + Custom 3D</span></div>
            <div className="spec-row"><span className="spec-label">Bundler</span><span className="spec-value">Vite 8</span></div>
          </div>
        </div>
      </div>
    </article>
  );
}
