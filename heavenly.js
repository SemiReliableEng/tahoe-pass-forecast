/* Heavenly Lifts 7-Day Wind-Hold Outlook — Zero-Build Static Frontend */

const HV_LIFTS = ["gondola", "sky"];

const HV_RISK_LABELS = {
  low: "Low",
  moderate: "Moderate",
  high: "High",
  very_high: "Very High",
};

const hvState = {
  payload: null,
  selectedLift: "gondola",
};

function hvEsc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function hvSetHtml(id, html) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

function hvSetText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function hvFmtPct(p) {
  return `${(100 * Number(p || 0)).toFixed(1)}%`;
}

function hvFmtDateShort(iso) {
  const parts = String(iso).split("-");
  if (parts.length !== 3) return iso;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function hvFmtUpdated(isoUtc) {
  if (!isoUtc) return "Unknown run";
  const dt = new Date(isoUtc);
  if (Number.isNaN(dt.getTime())) return isoUtc;
  return dt.toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

function hvProbClass(p) {
  if (p >= 0.70) return "hv-prob-vhigh";
  if (p >= 0.40) return "hv-prob-high";
  return "";
}

function hvRiskBadge(tier) {
  const t = HV_RISK_LABELS[tier] ? tier : "low";
  return `<span class="hv-risk-badge hv-risk-${t}">${HV_RISK_LABELS[t]}</span>`;
}

function hvRenderHeader() {
  const p = hvState.payload;
  const updated = hvFmtUpdated(p.generated_at_utc);
  const metaHtml = `<span>Updated <strong>${hvEsc(updated)}</strong></span>`;
  hvSetHtml("hv-header-meta", metaHtml);
  hvSetHtml("hv-mobile-meta-bar", metaHtml);
  hvSetText("hv-model-meta", `Model bundle: ${p.model_version || "unknown"}.`);
}

function hvRenderHeroCards() {
  const p = hvState.payload;
  const html = HV_LIFTS.map((lift) => {
    const info = p.lifts[lift];
    if (!info) return "";
    const days = info.days || [];
    const d0 = days[0];
    const d1 = days[1];
    const topTier = d0 ? d0.risk_tier : "low";
    const sel = hvState.selectedLift === lift ? " selected" : "";

    const renderDay = (label, d) => {
      if (!d) return `<div class="hv-day-box"><div class="hv-day-label">${label}</div><div class="hv-day-meta">No data</div></div>`;
      const srcLabel = d.weather_source === "hrrr_3km" ? "HRRR 3km" : "GFS";
      const srcCls = d.weather_source === "hrrr_3km" ? "hv-src-pill hv-src-hrrr" : "hv-src-pill";
      return `
        <div class="hv-day-box">
          <div class="hv-day-label">
            <span>${label} · ${hvEsc(hvFmtDateShort(d.date_local))}</span>
            <span class="${srcCls}">${srcLabel}</span>
          </div>
          <div class="hv-prob-big ${hvProbClass(d.p_any_hold)}">${hvFmtPct(d.p_any_hold)}</div>
          <div class="hv-day-meta">wind ${hvFmtPct(d.p_wind_hold)} · ${d.gust10_max_mph ?? "-"} mph ${hvEsc(d.wind_dir_cardinal || "")}</div>
          <div class="hv-day-meta">xw ${d.crosswind_80m_mph ?? "-"} mph · snow ${d.snow_24h_in ?? "-"}"</div>
        </div>`;
    };

    return `
      <div class="hv-card${sel}" data-lift="${lift}" role="button" tabindex="0">
        <div class="hv-card-head">
          <div>
            <h2 class="hv-lift-name">${hvEsc(info.name)}</h2>
            <div class="hv-lift-sub">Top ${Number(info.top_elevation_ft || 0).toLocaleString()} ft · ${hvEsc(info.primary_anchor)} · line ${Math.round(Number(info.bearing_deg || 0))}°</div>
          </div>
          ${hvRiskBadge(topTier)}
        </div>
        <div class="hv-days-split">
          ${renderDay("Today", d0)}
          ${renderDay("Tomorrow", d1)}
        </div>
      </div>`;
  }).join("");
  hvSetHtml("hv-hero-cards", html);

  document.querySelectorAll(".hv-card").forEach((card) => {
    const activate = () => {
      hvState.selectedLift = card.getAttribute("data-lift") || "gondola";
      hvSyncLiftPicker();
      hvRenderHeroCards();
      hvRenderTable();
    };
    card.addEventListener("click", activate);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        activate();
      }
    });
  });
}

function hvRenderChart() {
  const svg = document.getElementById("hv-chart");
  if (!svg) return;
  const p = hvState.payload;
  const gDays = (p.lifts.gondola && p.lifts.gondola.days) || [];
  const sDays = (p.lifts.sky && p.lifts.sky.days) || [];
  const n = Math.max(gDays.length, sDays.length);
  if (n === 0) {
    svg.innerHTML = "";
    return;
  }

  const W = 920;
  const H = 260;
  const padL = 48;
  const padR = 24;
  const padT = 20;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const xAt = (i) => (n === 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW);
  const yAt = (prob) => padT + (1 - Math.max(0, Math.min(1, Number(prob || 0)))) * plotH;

  let out = "";

  // Shade HRRR 3km window (indices 0-1)
  if (n >= 2) {
    const xEnd = xAt(1) + (plotW / Math.max(1, n - 1)) * 0.5;
    out += `<rect x="${padL}" y="${padT}" width="${Math.max(0, xEnd - padL).toFixed(1)}" height="${plotH}" fill="var(--chart-nwp-tint)"/>`;
    out += `<line x1="${xEnd.toFixed(1)}" y1="${padT}" x2="${xEnd.toFixed(1)}" y2="${padT + plotH}" stroke="var(--border-strong)" stroke-dasharray="4 4"/>`;
  }

  // Horizontal probability gridlines
  [0, 0.25, 0.5, 0.75, 1.0].forEach((tick) => {
    const y = yAt(tick);
    out += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--chart-grid)" stroke-width="1"/>`;
    out += `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" font-family="var(--font-mono)" fill="var(--ink-muted)">${Math.round(tick * 100)}%</text>`;
  });

  // X-axis date labels
  for (let i = 0; i < n; i++) {
    const d = gDays[i] || sDays[i];
    if (!d) continue;
    const x = xAt(i);
    out += `<text x="${x.toFixed(1)}" y="${H - 14}" text-anchor="middle" font-size="11" font-family="var(--font-mono)" fill="var(--ink-secondary)">${hvEsc(hvFmtDateShort(d.date_local))}</text>`;
  }

  const drawSeries = (days, color, label) => {
    if (!days.length) return;
    const pts = days.map((d, i) => `${xAt(i).toFixed(1)},${yAt(d.p_any_hold).toFixed(1)}`).join(" ");
    out += `<polyline fill="none" stroke="${color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${pts}"/>`;
    days.forEach((d, i) => {
      const cx = xAt(i).toFixed(1);
      const cy = yAt(d.p_any_hold).toFixed(1);
      out += `<circle class="hv-pt" data-lift="${label}" data-idx="${i}" cx="${cx}" cy="${cy}" r="4.8" fill="${color}" stroke="var(--chart-dot-stroke)" stroke-width="1.8" style="cursor:pointer;"/>`;
    });
  };

  drawSeries(gDays, "var(--accent-r2)", "gondola");
  drawSeries(sDays, "var(--accent-closure)", "sky");
  svg.innerHTML = out;

  const updateReadout = (idx) => {
    const gd = gDays[idx];
    const sd = sDays[idx];
    const ref = gd || sd;
    if (!ref) return;
    const gTxt = gd ? `Gondola <strong>${hvFmtPct(gd.p_any_hold)}</strong> (wind ${hvFmtPct(gd.p_wind_hold)}, ${gd.gust10_max_mph ?? "-"} mph ${hvEsc(gd.wind_dir_cardinal || "")})` : "";
    const sTxt = sd ? `Sky <strong>${hvFmtPct(sd.p_any_hold)}</strong> (wind ${hvFmtPct(sd.p_wind_hold)}, ${sd.gust10_max_mph ?? "-"} mph ${hvEsc(sd.wind_dir_cardinal || "")})` : "";
    hvSetHtml("hv-readout", `<span><strong>${hvEsc(hvFmtDateShort(ref.date_local))}</strong> (${hvEsc(ref.weather_source)}) — ${[gTxt, sTxt].filter(Boolean).join(" · ")}</span>`);
  };

  svg.querySelectorAll(".hv-pt").forEach((el) => {
    const idx = Number(el.getAttribute("data-idx"));
    el.addEventListener("mouseenter", () => updateReadout(idx));
    el.addEventListener("click", () => updateReadout(idx));
  });
}

function hvRenderTable() {
  const info = hvState.payload.lifts[hvState.selectedLift];
  if (!info) return;
  hvSetText("hv-table-title", `${info.name} — 7-Day Breakdown`);
  const rows = (info.days || []).map((d) => {
    const srcCls = d.weather_source === "hrrr_3km" ? "hv-src-pill hv-src-hrrr" : "hv-src-pill";
    const srcLabel = d.weather_source === "hrrr_3km" ? "HRRR 3km" : "GFS";
    return `
      <tr>
        <td style="white-space:nowrap;font-weight:600;">${hvEsc(hvFmtDateShort(d.date_local))}</td>
        <td><span class="${srcCls}">${srcLabel}</span></td>
        <td class="hv-num ${hvProbClass(d.p_wind_hold)}">${hvFmtPct(d.p_wind_hold)}</td>
        <td class="hv-num ${hvProbClass(d.p_any_hold)}">${hvFmtPct(d.p_any_hold)}</td>
        <td>${hvRiskBadge(d.risk_tier)}</td>
        <td class="hv-num">${d.gust10_max_mph != null ? `${d.gust10_max_mph.toFixed(1)} mph` : "—"}</td>
        <td class="hv-num">${d.ws80_max_mph != null ? `${d.ws80_max_mph.toFixed(1)}` : "—"}</td>
        <td class="hv-num">${d.crosswind_80m_mph != null ? `${d.crosswind_80m_mph.toFixed(1)}` : "—"}</td>
        <td style="font-family:var(--font-mono);">${hvEsc(d.wind_dir_cardinal || "—")}</td>
        <td class="hv-num">${d.hrs_gust_ge_35 ?? 0}</td>
        <td class="hv-num">${d.snow_24h_in != null ? `${d.snow_24h_in.toFixed(1)}"` : "—"}</td>
        <td class="hv-num">${d.temp_mean_f != null ? `${Math.round(d.temp_mean_f)}°F` : "—"}</td>
      </tr>`;
  }).join("");
  hvSetHtml("hv-table-body", rows);
}

function hvRenderBenchmarks() {
  const benches = hvState.payload.lowo_benchmarks || {};
  const cards = [];
  HV_LIFTS.forEach((lift) => {
    const info = hvState.payload.lifts[lift];
    const lb = benches[lift] || {};
    ["y_any", "y_wind"].forEach((tkey) => {
      const m = lb[tkey];
      if (!m) return;
      const tLabel = tkey === "y_any" ? "Any Hold" : "Explicit Wind Hold";
      const calHtml = (m.calibration || []).map((b) => {
        const obsPct = b.obs_rate != null ? Math.round(b.obs_rate * 100) : 0;
        const predPct = b.mean_pred != null ? Math.round(b.mean_pred * 100) : 0;
        const right = b.days ? `obs ${obsPct}% (${b.days})` : "n=0";
        return `
          <div class="hv-cal-row">
            <span>${hvEsc(b.label)}</span>
            <div class="hv-cal-track">
              <div class="hv-cal-obs" style="width:${obsPct}%;"></div>
              ${b.mean_pred != null ? `<div class="hv-cal-pred" style="left:${predPct}%;" title="Mean predicted ${predPct}%"></div>` : ""}
            </div>
            <span style="text-align:right;">${right}</span>
          </div>`;
      }).join("");

      cards.push(`
        <div class="hv-bench-card">
          <div class="hv-bench-title">
            <span>${hvEsc(info ? info.name : lift)} · ${tLabel}</span>
            <span class="hv-src-pill">${hvEsc(m.model)}</span>
          </div>
          <div class="hv-metric-chips">
            <span class="hv-metric-chip">AUC <strong>${Number(m.roc_auc).toFixed(3)}</strong></span>
            <span class="hv-metric-chip">PR-AUC <strong>${Number(m.pr_auc).toFixed(3)}</strong></span>
            <span class="hv-metric-chip">BSS <strong>${Number(m.bss).toFixed(3)}</strong></span>
            <span class="hv-metric-chip">Brier <strong>${Number(m.brier).toFixed(4)}</strong></span>
            <span class="hv-metric-chip">${m.n_winters} winters · ${m.n_days}d</span>
          </div>
          ${calHtml}
        </div>`);
    });
  });
  hvSetHtml("hv-benchmarks", cards.join(""));
}

function hvSyncLiftPicker() {
  document.querySelectorAll("#hv-lift-picker .seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-lift") === hvState.selectedLift);
  });
}

function hvBindEvents() {
  document.querySelectorAll("#hv-lift-picker .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      hvState.selectedLift = btn.getAttribute("data-lift") || "gondola";
      hvSyncLiftPicker();
      hvRenderHeroCards();
      hvRenderTable();
    });
  });
}

async function hvInit() {
  hvBindEvents();
  const loadingEl = document.getElementById("hv-loading");
  const errEl = document.getElementById("hv-error");
  const contentEl = document.getElementById("hv-content");

  try {
    const bust = `?v=${Math.floor(Date.now() / 60_000)}`;
    const resp = await fetch(`./data/heavenly.json${bust}`);
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} loading heavenly.json`);
    }
    hvState.payload = await resp.json();
    if (loadingEl) loadingEl.hidden = true;
    if (contentEl) contentEl.hidden = false;
    hvRenderHeader();
    hvRenderHeroCards();
    hvRenderChart();
    hvRenderTable();
    hvRenderBenchmarks();
  } catch (err) {
    if (loadingEl) loadingEl.hidden = true;
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = `Unable to load Heavenly lift forecast data: ${err.message}`;
    }
  }
}

hvInit();
