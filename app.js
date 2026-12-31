/* Sierra Pass Outlook — Zero-Build Static Frontend */

const ROUTES = ["I-80", "US-50", "SR-88"];

const state = {
  latest: null,
  verification: null,
  activeTab: "outlook",
  selectedRoute: "I-80",
  verifRoute: "I-80",
  replayTarget: "r2",
  replayLead: "0-24h",
};

const fmtPct = (v) => (v == null || Number.isNaN(v) ? "—" : `${Math.round(v * 100)}%`);
const fmtPct1 = (v) => (v == null || Number.isNaN(v) ? "—" : `${(v * 100).toFixed(1)}%`);
const fmtNum = (v, d = 3) => (v == null || Number.isNaN(v) ? "—" : Number(v).toFixed(d));

function formatPstShort(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d) + " PST";
}

function formatPstAxis(iso, includeHour = false) {
  const d = new Date(iso);
  const opts = {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    month: "numeric",
    day: "numeric",
  };
  if (includeHour) {
    opts.hour = "numeric";
    opts.hour12 = true;
  }
  return new Intl.DateTimeFormat("en-US", opts).format(d);
}

function badgeMeta(badge) {
  switch (badge) {
    case "OPEN":
      return { label: "OPEN", cls: "status-open" };
    case "R-1":
      return { label: "R-1 CHAINS", cls: "status-r1" };
    case "R-2":
      return { label: "R-2 CHAINS", cls: "status-r2" };
    case "R-3":
      return { label: "R-3 CHAINS", cls: "status-closed" };
    case "AVY_CLOSED":
      return { label: "AVY CLOSED", cls: "status-closed" };
    case "WX_CLOSED":
      return { label: "WX CLOSED", cls: "status-closed" };
    case "CLOSED":
      return { label: "CLOSED", cls: "status-closed" };
    case "ACCIDENT_CLOSED":
      return { label: "ACCIDENT CLS", cls: "status-accident" };
    default:
      return { label: badge || "UNKNOWN", cls: "status-accident" };
  }
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function setTab(tab) {
  state.activeTab = tab;
  document.getElementById("tab-outlook").setAttribute("aria-selected", tab === "outlook" ? "true" : "false");
  document.getElementById("tab-verification").setAttribute("aria-selected", tab === "verification" ? "true" : "false");
  document.getElementById("view-outlook").hidden = tab !== "outlook";
  document.getElementById("view-verification").hidden = tab !== "verification";
  if (tab === "verification") {
    renderVerificationView();
  }
}

/* ---------- VIEW 1: 7-DAY OUTLOOK ---------- */

function renderHeaderMeta() {
  const el = document.getElementById("header-meta");
  el.innerHTML = `
    <strong>Updated ${escapeHtml(formatPstShort(state.latest.generated_at_utc))}</strong>
    <span class="mono">${escapeHtml(state.latest.model_version || "v1")}</span>
  `;
}

function renderCorridorCards() {
  const wrap = document.getElementById("corridor-cards");
  const nowIso = state.latest.generated_at_utc;

  wrap.innerHTML = ROUTES.map((route) => {
    const c = state.latest.corridors[route];
    if (!c) return "";
    const bm = badgeMeta(c.live_status?.badge);
    const future24 = (c.hourly || []).filter((h) => h.t >= nowIso && (h.lh ?? 0) <= 36);
    const slice = future24.length ? future24 : (c.hourly || []).slice(0, 24);
    const peakR2 = slice.length ? Math.max(...slice.map((h) => h.p_r2 || 0)) : 0;
    const peakWx = slice.length ? Math.max(...slice.map((h) => h.p_wx || 0)) : 0;
    const totalSnowIn = (c.hourly || []).reduce((acc, h) => acc + (h.sn_cm || 0), 0) / 2.54;

    const alertsHtml = (c.active_alerts || [])
      .slice(0, 3)
      .map((a) => {
        const isAdv = /advisory|watch/i.test(a.event);
        return `<span class="alert-tag ${isAdv ? "advisory" : ""}">${escapeHtml(a.event)}</span>`;
      })
      .join("");

    let sr88Note = "";
    if (route === "SR-88" && (c.live_status?.carson_spur_closed || c.live_status?.carson_pass_closed)) {
      const parts = [];
      if (c.live_status.carson_spur_closed) parts.push("Spur Closed");
      if (c.live_status.carson_pass_closed) parts.push("Pass Closed");
      sr88Note = `<span class="alert-tag">${parts.join(" · ")}</span>`;
    }

    return `
      <button class="corridor-card ${state.selectedRoute === route ? "is-selected" : ""}" data-route="${route}" id="card-${route}">
        <div class="card-top">
          <div>
            <div class="route-code">${route} <span class="pass-elev">${Number(c.elevation_ft).toLocaleString()} ft</span></div>
            <div class="pass-name">${escapeHtml(c.pass_name)}</div>
          </div>
          <span class="status-badge ${bm.cls}">${bm.label}</span>
        </div>
        ${alertsHtml || sr88Note ? `<div class="alert-strip">${sr88Note}${alertsHtml}</div>` : ""}
        <div class="card-metrics">
          <div class="metric-mini">
            <span class="metric-mini-label">Next 24h R-2+</span>
            <span class="metric-mini-value ${peakR2 >= 0.5 ? "high-r2" : ""}">${fmtPct(peakR2)}</span>
          </div>
          <div class="metric-mini">
            <span class="metric-mini-label">Next 24h Closure</span>
            <span class="metric-mini-value ${peakWx >= 0.25 ? "high-cls" : ""}">${fmtPct(peakWx)}</span>
          </div>
          <div class="metric-mini">
            <span class="metric-mini-label">7-Day Snow</span>
            <span class="metric-mini-value">${totalSnowIn.toFixed(0)}"</span>
          </div>
        </div>
      </button>
    `;
  }).join("");

  wrap.querySelectorAll(".corridor-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedRoute = btn.dataset.route;
      renderCorridorCards();
      renderOutlookDetail();
    });
  });
}

function renderOutlookDetail() {
  const route = state.selectedRoute;
  const c = state.latest.corridors[route];
  if (!c) return;

  document.getElementById("detail-title").textContent = `${route} — ${c.pass_name} (${Number(c.elevation_ft).toLocaleString()} ft)`;
  document.getElementById("detail-subtitle").textContent =
    `NWS forecast issued ${formatPstShort(c.forecast_issued_at_utc)} · Warm-started with ${c.lookback_hours || 0}h recent SNOTEL & wind`;

  // Legend
  const isSr88 = route === "SR-88";
  document.getElementById("outlook-chart-legend").innerHTML = `
    <span class="legend-item"><span class="legend-swatch" style="background:var(--accent-r2)"></span>R-2+ Chain Control</span>
    ${
      isSr88
        ? `<span class="legend-item"><span class="legend-swatch" style="background:var(--accent-closure)"></span>Carson Spur Closure</span>
           <span class="legend-item"><span class="legend-swatch" style="background:var(--accent-pass)"></span>Carson Pass Closure</span>`
        : `<span class="legend-item"><span class="legend-swatch" style="background:var(--accent-closure)"></span>Non-Accident Wx Closure</span>`
    }
    <span class="legend-item"><span class="legend-swatch bar" style="background:rgba(107,174,214,0.45)"></span>Hourly Snowfall</span>
  `;

  // Best travel windows
  const winEl = document.getElementById("best-windows-strip");
  const wins = c.best_windows || [];
  if (wins.length) {
    winEl.innerHTML =
      `<span class="windows-label">Lowest-Risk Travel Windows</span>` +
      wins.map((w) => `<span class="window-chip">${escapeHtml(w.label)} (${w.hours}h · R-2+ ≤ ${fmtPct(w.max_p_r2)})</span>`).join("");
  } else {
    winEl.innerHTML = `
      <span class="windows-label">Travel Windows</span>
      <span class="window-chip none">No low-risk (&lt;25% R-2+) windows forecast in the next 7 days — expect winter driving conditions.</span>
    `;
  }

  renderOutlookChart(route, c.hourly || []);
  renderBlocksTable(route, c.blocks_6h || []);
  renderLiveBulletin(c);
}

function renderOutlookChart(route, hours) {
  const svg = document.getElementById("outlook-chart");
  const tooltip = document.getElementById("outlook-tooltip");
  if (!hours.length) {
    svg.innerHTML = `<text x="480" y="155" text-anchor="middle" fill="#64768a" font-size="14">No hourly forecast points available.</text>`;
    return;
  }

  const W = 960;
  const H = 320;
  const pad = { top: 30, right: 20, bottom: 40, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const times = hours.map((h) => new Date(h.t).getTime());
  const tMin = times[0];
  const tMax = Math.max(times[times.length - 1], tMin + 3600_000);
  const xOf = (t) => pad.left + ((t - tMin) / (tMax - tMin)) * plotW;
  const yOf = (p) => pad.top + (1 - Math.max(0, Math.min(1, p))) * plotH;

  // Max hourly snow for subtle background bars (scaled to bottom 45% of plot)
  const maxSn = Math.max(2.5, ...hours.map((h) => (h.sn_cm || 0) / 2.54));
  const barW = Math.max(2, plotW / hours.length - 0.8);

  const isSr88 = route === "SR-88";
  const pathOf = (getter) =>
    hours
      .map((h, i) => `${i === 0 ? "M" : "L"}${xOf(times[i]).toFixed(1)},${yOf(getter(h)).toFixed(1)}`)
      .join(" ");

  const areaR2 =
    pathOf((h) => h.p_r2 || 0) +
    ` L${xOf(times[times.length - 1]).toFixed(1)},${yOf(0).toFixed(1)} L${xOf(times[0]).toFixed(1)},${yOf(0).toFixed(1)} Z`;

  // Day gridlines at PST midnight (skip colliding early tick within 68px of next midnight)
  const dayTicks = [];
  const seenDays = new Set();
  hours.forEach((h, i) => {
    const dayKey = formatPstAxis(h.t);
    const hrPst = Number(
      new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", hour12: false }).format(
        new Date(h.t)
      )
    );
    if (!seenDays.has(dayKey) && (hrPst === 0 || i === 0)) {
      const x = xOf(times[i]);
      if (dayTicks.length && x - dayTicks[dayTicks.length - 1].x < 68) {
        dayTicks[dayTicks.length - 1] = { x, label: dayKey };
      } else {
        dayTicks.push({ x, label: dayKey });
      }
      seenDays.add(dayKey);
    }
  });

  // Lead-time 72h uncertainty boundary
  const nowMs = new Date(state.latest.generated_at_utc).getTime();
  const xNow = Math.max(pad.left, Math.min(pad.left + plotW, xOf(nowMs)));
  const xDay3 = xOf(nowMs + 72 * 3600_000);

  const yTicks = [0, 0.25, 0.5, 0.75, 1.0];

  const snowBars = hours
    .map((h, i) => {
      const snIn = (h.sn_cm || 0) / 2.54;
      if (snIn <= 0.02) return "";
      const bh = (snIn / maxSn) * (plotH * 0.42);
      return `<rect x="${(xOf(times[i]) - barW / 2).toFixed(1)}" y="${(pad.top + plotH - bh).toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" fill="rgba(107,174,214,0.38)" rx="1"/>`;
    })
    .join("");

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = `
    <defs>
      <linearGradient id="r2Fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1668a8" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#1668a8" stop-opacity="0.02"/>
      </linearGradient>
    </defs>

    ${
      xDay3 < pad.left + plotW
        ? `<rect x="${Math.max(pad.left, xDay3).toFixed(1)}" y="${pad.top}" width="${Math.max(0, pad.left + plotW - Math.max(pad.left, xDay3)).toFixed(1)}" height="${plotH}" fill="rgba(15,30,46,0.035)"/>
           <line x1="${Math.max(pad.left, xDay3).toFixed(1)}" y1="${pad.top}" x2="${Math.max(pad.left, xDay3).toFixed(1)}" y2="${pad.top + plotH}" stroke="#cbd5e1" stroke-dasharray="3 3"/>
           <text x="${Math.min(pad.left + plotW - 4, Math.max(pad.left + 8, xDay3 + 4)).toFixed(1)}" y="16" fill="#64768a" font-size="10.5" font-family="JetBrains Mono, monospace">Day 4–7 (wider NWP uncertainty)</text>`
        : ""
    }

    ${yTicks
      .map(
        (t) => `
        <line x1="${pad.left}" y1="${yOf(t).toFixed(1)}" x2="${pad.left + plotW}" y2="${yOf(t).toFixed(1)}" stroke="#e3e9f0" stroke-width="1"/>
        <text x="${pad.left - 8}" y="${(yOf(t) + 4).toFixed(1)}" text-anchor="end" fill="#64768a" font-size="11" font-family="JetBrains Mono, monospace">${Math.round(t * 100)}%</text>
      `
      )
      .join("")}

    ${dayTicks
      .map(
        (d) => `
        <line x1="${d.x.toFixed(1)}" y1="${pad.top}" x2="${d.x.toFixed(1)}" y2="${pad.top + plotH}" stroke="#e3e9f0" stroke-dasharray="3 3"/>
        <text x="${(d.x + 4).toFixed(1)}" y="${H - 14}" fill="#3f5266" font-size="11" font-family="Inter, sans-serif" font-weight="600">${d.label}</text>
      `
      )
      .join("")}

    ${snowBars}

    <path d="${areaR2}" fill="url(#r2Fill)"/>
    <path d="${pathOf((h) => h.p_r2 || 0)}" fill="none" stroke="#1668a8" stroke-width="2.4" stroke-linejoin="round"/>
    ${
      isSr88
        ? `<path d="${pathOf((h) => h.p_spur || 0)}" fill="none" stroke="#c53b27" stroke-width="2.1" stroke-linejoin="round"/>
           <path d="${pathOf((h) => h.p_pass || 0)}" fill="none" stroke="#9e2a5b" stroke-width="1.9" stroke-dasharray="5 3" stroke-linejoin="round"/>`
        : `<path d="${pathOf((h) => h.p_wx || 0)}" fill="none" stroke="#c53b27" stroke-width="2.2" stroke-linejoin="round"/>`
    }

    ${
      nowMs >= tMin && nowMs <= tMax
        ? `<line x1="${xNow.toFixed(1)}" y1="${pad.top - 6}" x2="${xNow.toFixed(1)}" y2="${pad.top + plotH}" stroke="#0f1e2e" stroke-width="1.3" stroke-dasharray="4 3"/>
           <text x="${xNow.toFixed(1)}" y="16" text-anchor="middle" fill="#0f1e2e" font-size="10.5" font-weight="700" font-family="JetBrains Mono, monospace">NOW</text>`
        : ""
    }

    <line id="outlook-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" stroke="#0f1e2e" stroke-opacity="0.35" stroke-width="1" visibility="hidden"/>
    <circle id="outlook-dot-r2" r="4.5" fill="#1668a8" stroke="#ffffff" stroke-width="1.5" visibility="hidden"/>
    <circle id="outlook-dot-wx" r="4.5" fill="#c53b27" stroke="#ffffff" stroke-width="1.5" visibility="hidden"/>
    <rect id="outlook-hit" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>
  `;

  const hit = document.getElementById("outlook-hit");
  const crosshair = document.getElementById("outlook-crosshair");
  const dotR2 = document.getElementById("outlook-dot-r2");
  const dotWx = document.getElementById("outlook-dot-wx");

  const onMove = (ev) => {
    const rect = svg.getBoundingClientRect();
    const scaleX = W / rect.width;
    const mx = (ev.clientX - rect.left) * scaleX;
    const ratio = Math.max(0, Math.min(1, (mx - pad.left) / plotW));
    const targetT = tMin + ratio * (tMax - tMin);
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < times.length; i++) {
      const dist = Math.abs(times[i] - targetT);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    const h = hours[bestIdx];
    const cx = xOf(times[bestIdx]);
    crosshair.setAttribute("x1", cx.toFixed(1));
    crosshair.setAttribute("x2", cx.toFixed(1));
    crosshair.setAttribute("visibility", "visible");

    dotR2.setAttribute("cx", cx.toFixed(1));
    dotR2.setAttribute("cy", yOf(h.p_r2 || 0).toFixed(1));
    dotR2.setAttribute("visibility", "visible");

    const wxVal = isSr88 ? h.p_spur || 0 : h.p_wx || 0;
    dotWx.setAttribute("cx", cx.toFixed(1));
    dotWx.setAttribute("cy", yOf(wxVal).toFixed(1));
    dotWx.setAttribute("visibility", "visible");

    const snIn = ((h.sn_cm || 0) / 2.54).toFixed(2);
    const tempF = h.tc != null ? `${Math.round((h.tc * 9) / 5 + 32)}°F` : "—";
    const gustMph = h.g_kmh != null ? `${Math.round(h.g_kmh / 1.60934)} mph` : "—";

    tooltip.innerHTML = `
      <div class="tooltip-time">${escapeHtml(formatPstShort(h.t))}</div>
      <div class="tooltip-row"><span>R-2+ Chain Control</span><strong>${fmtPct1(h.p_r2)}</strong></div>
      ${
        isSr88
          ? `<div class="tooltip-row"><span>Carson Spur Closure</span><strong>${fmtPct1(h.p_spur)}</strong></div>
             <div class="tooltip-row"><span>Carson Pass Closure</span><strong>${fmtPct1(h.p_pass)}</strong></div>`
          : `<div class="tooltip-row"><span>Wx/Avy Closure</span><strong>${fmtPct1(h.p_wx)}</strong></div>`
      }
      <div class="tooltip-row"><span>Snow / Temp / Gust</span><strong>${snIn}" · ${tempF} · ${gustMph}</strong></div>
    `;

    const px = (cx / W) * rect.width;
    const placeLeft = px > rect.width * 0.65;
    tooltip.style.left = `${placeLeft ? px - 215 : px + 14}px`;
    tooltip.style.top = `14px`;
    tooltip.classList.add("visible");
  };

  const onLeave = () => {
    crosshair.setAttribute("visibility", "hidden");
    dotR2.setAttribute("visibility", "hidden");
    dotWx.setAttribute("visibility", "hidden");
    tooltip.classList.remove("visible");
  };

  hit.addEventListener("mousemove", onMove);
  hit.addEventListener("mouseleave", onLeave);
}

function renderProbCell(p, cls) {
  const pct = Math.round((p || 0) * 100);
  return `
    <span class="prob-cell">
      <span class="mono">${pct}%</span>
      <span class="prob-bar-track"><span class="prob-bar-fill ${cls}" style="width:${pct}%"></span></span>
    </span>
  `;
}

function renderBlocksTable(route, blocks) {
  const isSr88 = route === "SR-88";
  document.getElementById("blocks-thead").innerHTML = `
    <tr>
      <th>Day</th>
      <th>Window (PST)</th>
      <th class="num">Snow</th>
      <th class="num">Temp</th>
      <th class="num">Peak Gust</th>
      <th class="num">R-2+ Chains</th>
      ${isSr88 ? `<th class="num">Carson Spur</th><th class="num">Carson Pass</th>` : `<th class="num">Wx Closure</th>`}
    </tr>
  `;

  let prevDay = null;
  document.getElementById("blocks-tbody").innerHTML = blocks
    .map((b) => {
      const newDay = b.day_label !== prevDay;
      prevDay = b.day_label;
      return `
        <tr class="${newDay ? "day-divider" : ""}">
          <td><strong>${newDay ? escapeHtml(b.day_label) : ""}</strong></td>
          <td class="mono">${escapeHtml(b.window_pst)}</td>
          <td class="num mono">${b.snow_in > 0 ? `${b.snow_in.toFixed(1)}"` : "—"}</td>
          <td class="num mono">${b.temp_f != null ? `${b.temp_f}°F` : "—"}</td>
          <td class="num mono">${b.gust_mph != null ? `${b.gust_mph} mph` : "—"}</td>
          <td class="num">${renderProbCell(b.p_r2, "r2")}</td>
          ${
            isSr88
              ? `<td class="num">${renderProbCell(b.p_spur, "cls")}</td><td class="num">${renderProbCell(b.p_pass, "pass")}</td>`
              : `<td class="num">${renderProbCell(b.p_wx, "cls")}</td>`
          }
        </tr>
      `;
    })
    .join("");
}

function renderLiveBulletin(c) {
  const body = document.getElementById("live-bulletin-body");
  const ckpts = c.live_status?.checkpoints || [];
  const ckptHtml = ckpts.length
    ? ckpts
        .map((ck) => {
          const bm = badgeMeta(ck.status === "R-0" ? "OPEN" : ck.status.includes("CLOSED") ? "CLOSED" : ck.status);
          return `
            <div class="ckpt-row">
              <div>
                <div class="ckpt-loc">${escapeHtml(ck.location)} (${escapeHtml(ck.direction)})</div>
                <div class="ckpt-sub">${ck.elevation_ft ? `${Number(ck.elevation_ft).toLocaleString()} ft · ` : ""}${escapeHtml(ck.status_ts_local || "")}</div>
              </div>
              <span class="status-badge ${bm.cls}">${escapeHtml(ck.status)}</span>
            </div>
          `;
        })
        .join("")
    : `<div class="ckpt-sub">No active passenger checkpoints currently reported.</div>`;

  const alertsHtml = (c.active_alerts || []).length
    ? `<div style="margin-bottom:10px; display:flex; flex-direction:column; gap:6px;">
         ${c.active_alerts
           .map(
             (a) => `<div class="ckpt-row" style="background:var(--accent-closure-soft);">
               <div>
                 <div class="ckpt-loc" style="color:var(--accent-closure);">${escapeHtml(a.event)}</div>
                 <div class="ckpt-sub" style="color:var(--ink-secondary);">${escapeHtml(a.headline || "")}</div>
               </div>
             </div>`
           )
           .join("")}
       </div>`
    : "";

  body.innerHTML = `
    <div>
      ${alertsHtml}
      <div class="ckpt-list">${ckptHtml}</div>
    </div>
    <div>
      <div class="ckpt-sub" style="margin-bottom:6px;">Latest Caltrans CHIN Bulletin (${escapeHtml(formatPstShort(c.live_status?.observed_at_utc))})</div>
      <pre class="chin-pre">${escapeHtml(c.live_status?.chin_text || "No CHIN bulletin archived yet.")}</pre>
    </div>
  `;
}

/* ---------- VIEW 2: PREDICTIONS VS. ACTUALS ---------- */

function renderVerificationView() {
  const v = state.verification;
  if (!v) return;
  const route = state.verifRoute;
  const vc = v.corridors[route];
  if (!vc) return;

  const overallR2 = vc.live_scorecard?.overall?.r2 || { hours: 0 };
  const overallWx = vc.live_scorecard?.overall?.wx || { hours: 0 };
  const lowoR2 = vc.historical_lowo_benchmark?.y_r2 || {};
  const lowoWx = vc.historical_lowo_benchmark?.[route === "SR-88" ? "y_spur_closed" : "y_wx_closed"] || {};

  // Early accumulation transparency banner
  const banner = document.getElementById("verif-early-banner");
  if ((overallR2.hours || 0) < 48) {
    banner.hidden = false;
    banner.innerHTML = `
      <strong>Live tracking active (${vc.snapshots_archived} forecast snapshot${vc.snapshots_archived === 1 ? "" : "s"}, ${overallR2.hours || 0} verified hour${overallR2.hours === 1 ? "" : "s"} on ${route}):</strong>
      Going-forward verification updates automatically every 2 hours as Caltrans reports arrive.
      Full lead-time ROC-AUC &amp; Brier Skill Score unlock once both open and chain-control hours accumulate; the 15-winter out-of-sample benchmark is shown alongside for reference.
    `;
  } else {
    banner.hidden = true;
  }

  // KPIs
  document.getElementById("verif-kpis").innerHTML = `
    <div class="kpi-box">
      <div class="kpi-label">Forecast Snapshots</div>
      <div class="kpi-value">${vc.snapshots_archived}</div>
      <div class="kpi-note">Logged twice daily (${escapeHtml(v.model_version)})</div>
    </div>
    <div class="kpi-box">
      <div class="kpi-label">Verified Hours (${route})</div>
      <div class="kpi-value">${overallR2.hours || 0}</div>
      <div class="kpi-note">Matched against live Caltrans CHIN</div>
    </div>
    <div class="kpi-box">
      <div class="kpi-label">Live R-2+ Brier Score</div>
      <div class="kpi-value">${overallR2.brier != null ? fmtNum(overallR2.brier, 4) : "—"}</div>
      <div class="kpi-note">15-winter LOWO ref: ${lowoR2.brier != null ? fmtNum(lowoR2.brier, 4) : "—"} (lower is better)</div>
    </div>
    <div class="kpi-box">
      <div class="kpi-label">15-Winter LOWO ROC-AUC</div>
      <div class="kpi-value">${lowoR2.roc_auc != null ? fmtNum(lowoR2.roc_auc, 3) : "—"}</div>
      <div class="kpi-note">R-2+ BSS ${lowoR2.bss != null ? `+${lowoR2.bss.toFixed(2)}` : "—"} · Cls ROC ${lowoWx.roc_auc != null ? fmtNum(lowoWx.roc_auc, 3) : "—"}</div>
    </div>
  `;

  renderReplayChart(route, vc);
  renderLeadScoreTable(vc);
  renderCalibrationChart(route, lowoR2, lowoWx);
}

function renderReplayChart(route, vc) {
  const svg = document.getElementById("replay-chart");
  const tooltip = document.getElementById("replay-tooltip");
  const series = vc.replay_hourly || [];
  const target = state.replayTarget;
  const lead = state.replayLead;

  document.getElementById("replay-title").textContent =
    `${route} ${vc.pass_name} — ${target === "r2" ? "R-2+ Chain Control" : "Weather/Avy Closure"} (${lead} lead)`;

  document.getElementById("replay-legend").innerHTML = `
    <span class="legend-item"><span class="legend-swatch" style="background:${target === "r2" ? "var(--accent-r2)" : "var(--accent-closure)"}"></span>Predicted Probability (${lead})</span>
    <span class="legend-item"><span class="legend-swatch band" style="background:rgba(22,104,168,0.18)"></span>Actual R-2+</span>
    <span class="legend-item"><span class="legend-swatch band" style="background:rgba(197,59,39,0.22)"></span>Actual Wx/Avy Closure</span>
    <span class="legend-item"><span class="legend-swatch band" style="background:rgba(107,114,128,0.24)"></span>Accident Closure (excluded)</span>
  `;

  if (!series.length) {
    svg.innerHTML = `<text x="480" y="140" text-anchor="middle" fill="#64768a" font-size="14">Waiting for verified road observations to accumulate…</text>`;
    return;
  }

  const W = 960;
  const H = 280;
  const pad = { top: 20, right: 20, bottom: 38, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  // For early history (<24h), pad x-axis nicely so bars/points are legible
  const times = series.map((r) => new Date(r.t).getTime());
  const tMin = times[0];
  const tMax = Math.max(times[times.length - 1] + 3600_000, tMin + 24 * 3600_000);
  const xOf = (t) => pad.left + ((t - tMin) / (tMax - tMin)) * plotW;
  const yOf = (p) => pad.top + (1 - Math.max(0, Math.min(1, p))) * plotH;
  const hrW = Math.max(3, (3600_000 / (tMax - tMin)) * plotW);

  const bands = series
    .map((r, i) => {
      let fill = null;
      if (r.wx) fill = "rgba(197,59,39,0.22)";
      else if (r.acc) fill = "rgba(107,114,128,0.24)";
      else if (r.r2) fill = "rgba(22,104,168,0.16)";
      if (!fill) return "";
      return `<rect x="${xOf(times[i]).toFixed(1)}" y="${pad.top}" width="${(hrW + 0.5).toFixed(1)}" height="${plotH}" fill="${fill}"/>`;
    })
    .join("");

  const pts = [];
  series.forEach((r, i) => {
    const pObj = r.preds?.[lead];
    if (!pObj) return;
    const pVal = target === "r2" ? pObj.p_r2 : pObj.p_wx;
    if (pVal == null) return;
    pts.push({ idx: i, x: xOf(times[i]) + hrW / 2, y: yOf(pVal), p: pVal, r });
  });

  const lineColor = target === "r2" ? "#1668a8" : "#c53b27";
  const linePath = pts.map((pt, k) => `${k === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ");
  const dotsHtml =
    pts.length <= 72
      ? pts.map((pt) => `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="4" fill="${lineColor}" stroke="#fff" stroke-width="1.5"/>`).join("")
      : "";

  const yTicks = [0, 0.25, 0.5, 0.75, 1.0];
  const tickCount = 6;
  const xTicks = Array.from({ length: tickCount }, (_, i) => {
    const t = tMin + (i / (tickCount - 1)) * (tMax - tMin);
    const anchor = i === 0 ? "start" : i === tickCount - 1 ? "end" : "middle";
    return { x: xOf(t), anchor, label: formatPstAxis(new Date(t).toISOString(), tMax - tMin <= 48 * 3600_000) };
  });

  svg.innerHTML = `
    ${yTicks
      .map(
        (t) => `
        <line x1="${pad.left}" y1="${yOf(t).toFixed(1)}" x2="${pad.left + plotW}" y2="${yOf(t).toFixed(1)}" stroke="#e3e9f0"/>
        <text x="${pad.left - 8}" y="${(yOf(t) + 4).toFixed(1)}" text-anchor="end" fill="#64768a" font-size="11" font-family="JetBrains Mono, monospace">${Math.round(t * 100)}%</text>
      `
      )
      .join("")}
    ${xTicks
      .map(
        (d) => `<text x="${d.x.toFixed(1)}" y="${H - 12}" text-anchor="${d.anchor}" fill="#3f5266" font-size="10.5" font-family="Inter, sans-serif">${d.label}</text>`
      )
      .join("")}
    ${bands}
    ${pts.length >= 2 ? `<path d="${linePath}" fill="none" stroke="${lineColor}" stroke-width="2.5" stroke-linejoin="round"/>` : ""}
    ${dotsHtml}
    ${
      !pts.length
        ? `<text x="${pad.left + plotW / 2}" y="${pad.top + plotH / 2}" text-anchor="middle" fill="#64768a" font-size="13">No archived ${lead} lead predictions have matured yet — check 0–24h lead or check back after the next storm cycle.</text>`
        : ""
    }
    <rect id="replay-hit" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>
  `;

  const hit = document.getElementById("replay-hit");
  hit.addEventListener("mousemove", (ev) => {
    const rect = svg.getBoundingClientRect();
    const mx = ((ev.clientX - rect.left) * W) / rect.width;
    const targetT = tMin + Math.max(0, Math.min(1, (mx - pad.left) / plotW)) * (tMax - tMin);
    let best = series[0];
    let bestD = Infinity;
    for (let i = 0; i < times.length; i++) {
      const d = Math.abs(times[i] - targetT);
      if (d < bestD) {
        bestD = d;
        best = series[i];
      }
    }
    if (!best || bestD > 3600_000 * 2) {
      tooltip.classList.remove("visible");
      return;
    }
    const pObj = best.preds?.[lead];
    const pVal = pObj ? (target === "r2" ? pObj.p_r2 : pObj.p_wx) : null;
    tooltip.innerHTML = `
      <div class="tooltip-time">${escapeHtml(formatPstShort(best.t))}</div>
      <div class="tooltip-row"><span>Actual Status</span><strong>${escapeHtml(badgeMeta(best.badge).label)}</strong></div>
      <div class="tooltip-row"><span>Predicted (${lead})</span><strong>${pVal != null ? fmtPct1(pVal) : "No snapshot"}</strong></div>
    `;
    const px = ((xOf(new Date(best.t).getTime()) + hrW / 2) / W) * rect.width;
    tooltip.style.left = `${px > rect.width * 0.65 ? px - 210 : px + 14}px`;
    tooltip.style.top = `14px`;
    tooltip.classList.add("visible");
  });
  hit.addEventListener("mouseleave", () => tooltip.classList.remove("visible"));
}

function renderLeadScoreTable(vc) {
  const byLead = vc.live_scorecard?.by_lead || {};
  const overall = vc.live_scorecard?.overall?.r2 || { hours: 0 };
  const rows = [
    ...(state.verification.lead_buckets || []).map((b) => ({ label: b, m: byLead[b]?.r2 || { hours: 0 } })),
    { label: "All Leads", m: overall, bold: true },
  ];

  document.getElementById("lead-score-tbody").innerHTML = rows
    .map(
      ({ label, m, bold }) => `
      <tr ${bold ? 'class="day-divider"' : ""}>
        <td>${bold ? `<strong>${label}</strong>` : label}</td>
        <td class="num mono">${m.hours || 0}</td>
        <td class="num mono">${m.hours ? fmtPct1(m.base_rate) : "—"}</td>
        <td class="num mono">${m.hours ? fmtPct1(m.mean_pred) : "—"}</td>
        <td class="num mono">${m.brier != null ? fmtNum(m.brier, 4) : "—"}</td>
        <td class="num mono">${m.roc_auc != null ? fmtNum(m.roc_auc, 3) : "—"}</td>
      </tr>
    `
    )
    .join("");
}

function renderCalibrationChart(route, lowoR2, lowoWx) {
  const svg = document.getElementById("calibration-chart");
  const cal = lowoR2.calibration || [];
  document.getElementById("cal-subtitle").textContent =
    `${route} R-2+ reliability across ${lowoR2.n_winters || 15} held-out winters (${(lowoR2.n_hours || 0).toLocaleString()} hrs).`;

  const W = 460;
  const H = 250;
  const pad = { top: 18, right: 20, bottom: 38, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const xOf = (p) => pad.left + p * plotW;
  const yOf = (p) => pad.top + (1 - p) * plotH;

  const ticks = [0, 0.25, 0.5, 0.75, 1.0];
  const path = cal.map((b, i) => `${i === 0 ? "M" : "L"}${xOf(b.mean_pred).toFixed(1)},${yOf(b.obs_rate).toFixed(1)}`).join(" ");

  svg.innerHTML = `
    ${ticks
      .map(
        (t) => `
        <line x1="${pad.left}" y1="${yOf(t).toFixed(1)}" x2="${pad.left + plotW}" y2="${yOf(t).toFixed(1)}" stroke="#e3e9f0"/>
        <line x1="${xOf(t).toFixed(1)}" y1="${pad.top}" x2="${xOf(t).toFixed(1)}" y2="${pad.top + plotH}" stroke="#eef2f6"/>
        <text x="${pad.left - 8}" y="${(yOf(t) + 4).toFixed(1)}" text-anchor="end" fill="#64768a" font-size="10.5" font-family="JetBrains Mono, monospace">${Math.round(t * 100)}%</text>
        <text x="${xOf(t).toFixed(1)}" y="${H - 18}" text-anchor="middle" fill="#64768a" font-size="10.5" font-family="JetBrains Mono, monospace">${Math.round(t * 100)}%</text>
      `
      )
      .join("")}
    <text x="${pad.left + plotW / 2}" y="${H - 3}" text-anchor="middle" fill="#64768a" font-size="10.5">Predicted Probability</text>
    <line x1="${xOf(0)}" y1="${yOf(0)}" x2="${xOf(1)}" y2="${yOf(1)}" stroke="#94a3b8" stroke-dasharray="4 4" stroke-width="1.4"/>
    ${cal.length >= 2 ? `<path d="${path}" fill="none" stroke="#1668a8" stroke-width="2.4"/>` : ""}
    ${cal
      .map(
        (b) => `
        <circle cx="${xOf(b.mean_pred).toFixed(1)}" cy="${yOf(b.obs_rate).toFixed(1)}" r="4.8" fill="#1668a8" stroke="#ffffff" stroke-width="1.6">
          <title>${b.label}: predicted ${fmtPct1(b.mean_pred)}, observed ${fmtPct1(b.obs_rate)} (${b.hours.toLocaleString()} hrs)</title>
        </circle>
      `
      )
      .join("")}
  `;

  document.getElementById("lowo-summary-strip").innerHTML = `
    <strong>${route} 15-Winter Benchmark:</strong>
    R-2+ ROC-AUC <span class="mono">${fmtNum(lowoR2.roc_auc, 3)}</span> · PR-AUC <span class="mono">${fmtNum(lowoR2.pr_auc, 3)}</span> · BSS <span class="mono">${lowoR2.bss != null ? `+${lowoR2.bss.toFixed(2)}` : "—"}</span>
    &nbsp;|&nbsp;
    Closure ROC-AUC <span class="mono">${fmtNum(lowoWx.roc_auc, 3)}</span> · PR-AUC <span class="mono">${fmtNum(lowoWx.pr_auc, 3)}</span>
  `;
}

/* ---------- BOOTSTRAP ---------- */

function bindEvents() {
  document.getElementById("tab-outlook").addEventListener("click", () => setTab("outlook"));
  document.getElementById("tab-verification").addEventListener("click", () => setTab("verification"));
  document.getElementById("brand-home").addEventListener("click", (e) => {
    e.preventDefault();
    setTab("outlook");
  });

  document.querySelectorAll("#verif-corridor-picker .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.verifRoute = btn.dataset.route;
      document.querySelectorAll("#verif-corridor-picker .seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderVerificationView();
    });
  });

  document.querySelectorAll("#replay-target-picker .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.replayTarget = btn.dataset.target;
      document.querySelectorAll("#replay-target-picker .seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderVerificationView();
    });
  });

  document.querySelectorAll("#replay-lead-picker .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.replayLead = btn.dataset.lead;
      document.querySelectorAll("#replay-lead-picker .seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderVerificationView();
    });
  });
}

async function init() {
  bindEvents();
  try {
    const bust = `?v=${Math.floor(Date.now() / 60_000)}`;
    const [latestResp, verifResp] = await Promise.all([
      fetch(`./data/latest.json${bust}`),
      fetch(`./data/verification.json${bust}`),
    ]);
    if (!latestResp.ok || !verifResp.ok) {
      throw new Error(`HTTP ${latestResp.status}/${verifResp.status} loading forecast data`);
    }
    state.latest = await latestResp.json();
    state.verification = await verifResp.json();

    document.getElementById("loading-state").hidden = true;
    renderHeaderMeta();
    renderCorridorCards();
    renderOutlookDetail();
    setTab(window.location.hash === "#verification" ? "verification" : "outlook");
  } catch (err) {
    document.getElementById("loading-state").hidden = true;
    const errEl = document.getElementById("error-state");
    errEl.hidden = false;
    errEl.textContent = `Unable to load forecast data: ${err.message}`;
  }
}

init();
