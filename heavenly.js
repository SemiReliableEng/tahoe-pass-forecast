/* Heavenly Lifts 7-Day Wind-Hold Outlook — Zero-Build Static Frontend */

const HV_LIFTS = ["gondola", "sky"];

const HV_RISK_LABELS = {
  low: "Low",
  moderate: "Moderate",
  high: "High",
  very_high: "Very High",
};

const HV_LIVE_LABELS = {
  open: { text: "OPEN", cls: "hv-live-open" },
  scheduled: { text: "SCHEDULED", cls: "hv-live-delay" },
  wind_hold: { text: "WIND HOLD", cls: "hv-live-hold" },
  hold_unspecified: { text: "ON HOLD", cls: "hv-live-hold" },
  closed_for_day: { text: "CLOSED", cls: "hv-live-closed" },
  closed_after_hours: { text: "CLOSED", cls: "hv-live-muted" },
  closed_mechanical: { text: "MAINT / CLOSED", cls: "hv-live-closed" },
  closed_seasonal: { text: "SEASON CLOSED", cls: "hv-live-muted" },
  weather_delay: { text: "DELAYED", cls: "hv-live-delay" },
};

const hvState = {
  payload: null,
  selectedLift: "gondola",
  chartZoom: "7d",
};

(function hvApplyThemeOverride() {
  const t = (new URLSearchParams(window.location.search).get("theme") || "").trim().toLowerCase();
  if (t === "dark" || t === "light") {
    document.documentElement.setAttribute("data-theme", t);
  }
})();

const HV_PT_HOUR_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  hour: "numeric",
  hour12: false,
});

function hvIsMobileViewport() {
  return window.innerWidth <= 680;
}

function hvGetPtHour(isoUtc) {
  const dt = new Date(isoUtc);
  if (Number.isNaN(dt.getTime())) return -1;
  const parts = HV_PT_HOUR_FMT.formatToParts(dt);
  const hPart = parts.find((p) => p.type === "hour");
  const hr = hPart ? Number(hPart.value) : -1;
  return hr === 24 ? 0 : hr;
}

function hvFmtPtAxis(isoUtc) {
  const dt = new Date(isoUtc);
  if (Number.isNaN(dt.getTime())) return isoUtc;
  return dt.toLocaleDateString("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    month: "numeric",
    day: "numeric",
  });
}

function hvFmtPtWeekday(isoUtc) {
  const dt = new Date(isoUtc);
  if (Number.isNaN(dt.getTime())) return isoUtc;
  return dt.toLocaleDateString("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
  });
}

function hvFmtPtShort(isoUtc) {
  const dt = new Date(isoUtc);
  if (Number.isNaN(dt.getTime())) return isoUtc;
  return dt.toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

function hvFmtPtCompact(isoUtc) {
  const dt = new Date(isoUtc);
  if (Number.isNaN(dt.getTime())) return isoUtc;
  return dt.toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    hour: "numeric",
  });
}

function hvFmtPtMarker(isoUtc) {
  const dt = new Date(isoUtc);
  if (Number.isNaN(dt.getTime())) return "Last update";
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(dt)
    .replace(":00", "")
    .replace(" AM", "am")
    .replace(" PM", "pm");
  return `Last update at ${formatted}`;
}

function hvEsc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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
  if (p == null || Number.isNaN(Number(p))) return "—";
  return `${(100 * Number(p)).toFixed(1)}%`;
}

function hvFmtPctInt(p) {
  if (p == null || Number.isNaN(Number(p))) return "—";
  return `${Math.round(100 * Number(p))}%`;
}

function hvFmtDateShort(iso) {
  const parts = String(iso).split("-");
  if (parts.length !== 3) return iso;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function hvFmtDateCompact(iso) {
  const parts = String(iso).split("-");
  if (parts.length !== 3) return iso;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function hvFmtUpdated(isoUtc) {
  if (!isoUtc) return "Unknown run";
  const dt = new Date(isoUtc);
  if (Number.isNaN(dt.getTime())) return isoUtc;
  return dt.toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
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

function hvGustClass(mph) {
  if (mph == null || Number.isNaN(Number(mph))) return "";
  const v = Number(mph);
  if (v >= 45) return "hv-gust-vhigh";
  if (v >= 35) return "hv-gust-high";
  if (v >= 25) return "hv-gust-mod";
  return "hv-gust-low";
}

function hvRiskBadge(tier) {
  const t = HV_RISK_LABELS[tier] ? tier : "low";
  return `<span class="hv-risk-badge hv-risk-${t}">${HV_RISK_LABELS[t]}</span>`;
}

function hvFmtWindPair(d) {
  const sust = d.ws10_max_mph != null ? Math.round(Number(d.ws10_max_mph)) : "—";
  const gust = d.gust10_max_mph != null ? Math.round(Number(d.gust10_max_mph)) : "—";
  const dir = d.wind_dir_cardinal ? ` ${hvEsc(d.wind_dir_cardinal)}` : "";
  return `sust ${sust} / gust ${gust} mph${dir}`;
}

const HV_SHORT_NAMES = {
  gondola: "Gondola",
  sky: "Sky Express",
};

function hvLiftIconSvg(lift) {
  if (lift === "gondola") {
    return `<svg viewBox="0 0 40 40" aria-hidden="true">
      <rect x="2" y="2" width="36" height="36" rx="9" fill="#1668a8" stroke="var(--border-strong)" stroke-width="1.2"/>
      <line x1="7" y1="13" x2="33" y2="8" stroke="#dbeafe" stroke-width="2" stroke-linecap="round"/>
      <line x1="20" y1="10.5" x2="20" y2="16" stroke="#dbeafe" stroke-width="2" stroke-linecap="round"/>
      <rect x="12" y="16" width="16" height="14" rx="3.5" fill="#ffffff"/>
      <rect x="14.5" y="18.8" width="4.5" height="5.2" rx="1" fill="#1668a8"/>
      <rect x="21" y="18.8" width="4.5" height="5.2" rx="1" fill="#1668a8"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 40 40" aria-hidden="true">
    <rect x="2" y="2" width="36" height="36" rx="9" fill="#19744d" stroke="var(--border-strong)" stroke-width="1.2"/>
    <path d="M7 31 L16 17 L22 25 L26 19 L33 31 Z" fill="#dcfce7" fill-opacity="0.28"/>
    <line x1="7" y1="14" x2="33" y2="9" stroke="#dcfce7" stroke-width="2" stroke-linecap="round"/>
    <line x1="20" y1="11.5" x2="20" y2="18.5" stroke="#dcfce7" stroke-width="2" stroke-linecap="round"/>
    <path d="M14 19 H25 V25 H14" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="14" y1="25" x2="26" y2="25" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
  </svg>`;
}

const HV_OFFICIAL_STATUS_URL =
  "https://www.skiheavenly.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx";

function hvStatusBadgeMeta(lift) {
  const cs = hvState.payload.current_status;
  const ls = cs && cs.lifts ? cs.lifts[lift] : null;
  const d0 = hvState.payload.lifts[lift]?.days?.[0];
  const todayLocal = d0 ? String(d0.date_local || "") : "";
  const lsDate = ls ? String(ls.service_date_local || ls.date_local || "") : "";
  const isFresh = Boolean(ls && ls.state && (!todayLocal || !lsDate || lsDate >= todayLocal));
  if (isFresh) {
    const info = HV_LIVE_LABELS[ls.state] || { text: String(ls.state).toUpperCase(), cls: "hv-live-muted" };
    let cls = "status-accident";
    let dot = "var(--accent-accident)";
    if (ls.state === "open") {
      cls = "status-open";
      dot = "var(--accent-clear)";
    } else if (ls.state === "weather_delay" || ls.state === "scheduled") {
      cls = "status-r1";
      dot = "var(--accent-warn)";
    } else if (ls.state === "closed_after_hours" || ls.state === "closed_seasonal") {
      cls = "status-accident";
      dot = "var(--ink-muted)";
    } else if (ls.state === "wind_hold" || ls.state === "hold_unspecified" || ls.state === "closed_for_day" || ls.state === "closed_mechanical") {
      cls = "status-closed";
      dot = "var(--accent-closure)";
    }
    const stamp = [hvFmtDateCompact(lsDate), ls.local_time_hhmm || ""].filter(Boolean).join(" ");
    const fromOfficial = ls.source === "skiheavenly";
    const srcName = fromOfficial ? "Official Heavenly Lift Status" : "@HVconditions";
    return {
      label: info.text,
      cls,
      dot,
      href: fromOfficial ? HV_OFFICIAL_STATUS_URL : "https://x.com/HVconditions",
      title: stamp ? `${srcName}: ${stamp} PT` : srcName,
      stamp,
    };
  }
  const tier = d0 ? d0.risk_tier : "low";
  if (tier === "very_high") return { label: "VERY HIGH", cls: "status-closed", dot: "var(--accent-closure)", href: HV_OFFICIAL_STATUS_URL, title: "Forecast risk tier (no live update today)", stamp: "" };
  if (tier === "high") return { label: "HIGH RISK", cls: "status-r2", dot: "var(--accent-r2)", href: HV_OFFICIAL_STATUS_URL, title: "Forecast risk tier (no live update today)", stamp: "" };
  if (tier === "moderate") return { label: "MOD RISK", cls: "status-r1", dot: "var(--accent-warn)", href: HV_OFFICIAL_STATUS_URL, title: "Forecast risk tier (no live update today)", stamp: "" };
  return { label: "LOW RISK", cls: "status-open", dot: "var(--accent-clear)", href: HV_OFFICIAL_STATUS_URL, title: "Forecast risk tier (no live update today)", stamp: "" };
}

function hvRenderHeader() {
  const p = hvState.payload;
  const updated = hvFmtUpdated(p.generated_at_utc);
  const metaHtml = `<span>Updated <strong>${hvEsc(updated)}</strong></span>`;
  hvSetHtml("hv-header-meta", metaHtml);
  hvSetHtml("hv-mobile-meta-bar", metaHtml);
  hvSetText("hv-model-meta", `Model bundle: ${p.model_version || "unknown"}.`);
}

function hvRenderLiveBanner() {
  const cs = hvState.payload.current_status;
  const hasLive = cs && cs.lifts && (cs.lifts.gondola || cs.lifts.sky);
  const banner = document.getElementById("hv-live-banner");
  if (!banner) return;
  if (hasLive) {
    banner.hidden = true;
    return;
  }
  banner.hidden = false;
  hvSetHtml(
    "hv-live-banner",
    `<span>Live automated hold badges are not enabled yet on this runner. Check official real-time status at ` +
      `<a href="https://www.skiheavenly.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx" target="_blank" rel="noopener noreferrer">Heavenly Lift Status</a>` +
      ` or <a href="https://x.com/HVconditions" target="_blank" rel="noopener noreferrer">@HVconditions</a>.</span>`
  );
}

function hvRenderMobileLiftTabs() {
  const wrap = document.getElementById("hv-mobile-lift-tabs");
  if (!wrap || !hvState.payload) return;
  wrap.innerHTML = HV_LIFTS.map((lift) => {
    const bm = hvStatusBadgeMeta(lift);
    const isActive = hvState.selectedLift === lift;
    return `
      <button
        type="button"
        class="mobile-pass-tab ${isActive ? "active" : ""}"
        role="tab"
        aria-selected="${isActive ? "true" : "false"}"
        data-lift="${lift}"
      >
        <span class="status-dot" style="background:${bm.dot}" aria-hidden="true"></span>
        <span>${hvEsc(HV_SHORT_NAMES[lift] || lift)}</span>
      </button>`;
  }).join("");
  wrap.querySelectorAll(".mobile-pass-tab").forEach((btn) => {
    btn.addEventListener("click", () => hvSelectLift(btn.getAttribute("data-lift") || "gondola"));
  });
}

function hvRenderMobileHeroCard() {
  const wrap = document.getElementById("hv-mobile-hero-card");
  if (!wrap || !hvState.payload) return;
  const lift = hvState.selectedLift;
  const info = hvState.payload.lifts[lift];
  if (!info) return;
  const d0 = info.days?.[0];
  const d1 = info.days?.[1];
  const bm = hvStatusBadgeMeta(lift);
  const pToday = d0 ? d0.p_any_hold : null;
  const pTmrw = d1 ? d1.p_any_hold : null;
  const sust = d0 && d0.ws10_max_mph != null ? Math.round(Number(d0.ws10_max_mph)) : "—";
  const gust = d0 && d0.gust10_max_mph != null ? Math.round(Number(d0.gust10_max_mph)) : "—";
  const dir = d0 && d0.wind_dir_cardinal ? ` ${hvEsc(d0.wind_dir_cardinal)}` : "";

  wrap.innerHTML = `
    <div class="card-top">
      <div class="hero-title-group">
        <span class="highway-shield compact">${hvLiftIconSvg(lift)}</span>
        <div>
          <div class="route-code">${hvEsc(HV_SHORT_NAMES[lift] || lift)} <span class="pass-elev">${Number(info.top_elevation_ft || 0).toLocaleString()} ft</span></div>
          <div class="pass-name">${hvEsc(info.name)}${bm.stamp ? ` · ${hvEsc(bm.stamp)} PT` : ""}</div>
        </div>
      </div>
      <a class="status-badge ${bm.cls}" href="${hvEsc(bm.href)}" target="_blank" rel="noopener noreferrer" title="${hvEsc(bm.title)}">
        ${hvEsc(bm.label)}<span class="status-ext-arrow" aria-hidden="true">↗</span>
      </a>
    </div>
    <div class="card-metrics" style="margin-top:10px;">
      <div class="metric-mini">
        <span class="metric-mini-label">Today Hold</span>
        <span class="metric-mini-value ${pToday >= 0.4 ? "high-r2" : ""}">${hvFmtPct(pToday)}</span>
      </div>
      <div class="metric-mini">
        <span class="metric-mini-label">Sust / Gust</span>
        <span class="metric-mini-value">${sust}/${gust}${dir}</span>
      </div>
      <div class="metric-mini">
        <span class="metric-mini-label">Tomorrow</span>
        <span class="metric-mini-value ${pTmrw >= 0.4 ? "high-r2" : ""}">${hvFmtPct(pTmrw)}</span>
      </div>
    </div>`;
}

function hvRenderLiftTabs() {
  const wrap = document.getElementById("hv-lift-tabs");
  if (!wrap || !hvState.payload) return;
  wrap.innerHTML = HV_LIFTS.map((lift) => {
    const info = hvState.payload.lifts[lift];
    if (!info) return "";
    const d0 = info.days?.[0];
    const d1 = info.days?.[1];
    const bm = hvStatusBadgeMeta(lift);
    const isSelected = hvState.selectedLift === lift;
    const pToday = d0 ? d0.p_any_hold : null;
    const pWind = d0 ? d0.p_wind_hold : null;
    const pTmrw = d1 ? d1.p_any_hold : null;
    const sust = d0 && d0.ws10_max_mph != null ? Math.round(Number(d0.ws10_max_mph)) : "—";
    const gust = d0 && d0.gust10_max_mph != null ? Math.round(Number(d0.gust10_max_mph)) : "—";

    return `
      <div
        class="corridor-tab ${isSelected ? "is-selected" : ""}"
        role="tab"
        aria-selected="${isSelected ? "true" : "false"}"
        aria-controls="hv-detail-panel"
        tabindex="${isSelected ? "0" : "-1"}"
        data-lift="${lift}"
        id="hv-tab-${lift}"
      >
        <span class="highway-shield">${hvLiftIconSvg(lift)}</span>
        <div class="tab-body">
          <div class="tab-row-top">
            <span class="tab-pass-title">${hvEsc(info.name)} <span class="pass-elev">${Number(info.top_elevation_ft || 0).toLocaleString()} ft</span></span>
            <a class="status-badge ${bm.cls}" href="${hvEsc(bm.href)}" target="_blank" rel="noopener noreferrer" title="${hvEsc(bm.title)}">
              ${hvEsc(bm.label)}${bm.stamp ? ` · ${hvEsc(bm.stamp)}` : ""}<span class="status-ext-arrow" aria-hidden="true">↗</span>
            </a>
          </div>
          <div class="tab-metrics">
            <span>Today <strong class="${pToday >= 0.4 ? "high-r2" : ""}">${hvFmtPct(pToday)}</strong></span>
            <span>Wind <strong class="${pWind >= 0.4 ? "high-cls" : ""}">${hvFmtPct(pWind)}</strong></span>
            <span>${sust}/${gust} mph</span>
            <span>Tmrw <strong>${hvFmtPct(pTmrw)}</strong></span>
          </div>
        </div>
      </div>`;
  }).join("");

  const tabs = Array.from(wrap.querySelectorAll(".corridor-tab"));
  tabs.forEach((tab, idx) => {
    const pick = () => hvSelectLift(tab.getAttribute("data-lift") || "gondola");
    tab.addEventListener("click", (ev) => {
      if (ev.target.closest("a.status-badge")) return;
      pick();
    });
    tab.addEventListener("keydown", (ev) => {
      if (ev.target.closest("a.status-badge")) return;
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        pick();
      } else if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
        ev.preventDefault();
        const nextIdx = (idx + (ev.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
        const nextLift = tabs[nextIdx].getAttribute("data-lift") || "gondola";
        hvSelectLift(nextLift);
        document.getElementById(`hv-tab-${nextLift}`)?.focus();
      }
    });
  });
}

function hvObsChipHtml(obs) {
  if (!obs) return "";
  let chip = "";
  if (obs.had_wind_hold) chip = `<span class="hv-hist-chip hv-live-hold">WIND</span>`;
  else if (obs.had_any_hold) chip = `<span class="hv-hist-chip hv-live-closed">HOLD</span>`;
  else if (obs.had_delay) chip = `<span class="hv-hist-chip hv-live-delay">DELAY</span>`;
  else if (obs.state === "open") chip = `<span class="hv-hist-chip hv-live-open">OPEN</span>`;
  else if (obs.state === "scheduled") chip = `<span class="hv-hist-chip hv-live-delay">SCHED</span>`;
  else chip = `<span class="hv-hist-chip hv-live-muted">${hvEsc(obs.state || "—")}</span>`;
  const openTime = obs.first_open_local ? `<span class="hv-open-time" title="First open (PT)">${hvEsc(obs.first_open_local)}</span>` : "";
  return `<span class="hv-status-stack">${chip}${openTime}</span>`;
}

const HV_PT_DATE_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function hvGetPtDate(isoUtc) {
  const dt = new Date(isoUtc);
  if (Number.isNaN(dt.getTime())) return "";
  return HV_PT_DATE_FMT.format(dt);
}

function hvActualStatusMeta(state) {
  switch (state) {
    case "open":
      return { key: "OPEN", label: "OPEN", solid: "var(--accent-clear)", wash: null };
    case "scheduled":
      return { key: "DELAY", label: "SCHEDULED", solid: "var(--accent-r2)", wash: "var(--chart-wash-r2)" };
    case "weather_delay":
      return { key: "DELAY", label: "DELAYED", solid: "var(--accent-r2)", wash: "var(--chart-wash-r2)" };
    case "wind_hold":
      return { key: "HOLD", label: "WIND HOLD", solid: "var(--accent-closure)", wash: "var(--chart-wash-closed)" };
    case "hold_unspecified":
      return { key: "HOLD", label: "ON HOLD", solid: "var(--accent-closure)", wash: "var(--chart-wash-closed)" };
    case "closed_for_day":
      return { key: "HOLD", label: "CLOSED", solid: "var(--accent-closure)", wash: "var(--chart-wash-closed)" };
    case "closed_mechanical":
      return { key: "HOLD", label: "MAINT / CLOSED", solid: "var(--accent-closure)", wash: "var(--chart-wash-closed)" };
    default:
      return null;
  }
}

function hvParseHhmmHour(hhmm) {
  if (!hhmm || typeof hhmm !== "string") return null;
  const parts = hhmm.split(":");
  const hr = Number(parts[0]);
  return Number.isFinite(hr) ? hr : null;
}

function hvResolveActualState(h, lift, payload, nowMs) {
  if (h && h.actual_state) return h.actual_state;
  if (!h || !payload) return null;
  const hMs = new Date(h.t).getTime();
  if (Number.isNaN(hMs) || hMs > nowMs) return null;
  const hrPt = hvGetPtHour(h.t);
  if (hrPt < 8 || hrPt >= 16) return null;

  const dLocal = hvGetPtDate(h.t);
  if (!dLocal) return null;

  const cs = payload.current_status?.lifts?.[lift];
  const csDate = cs ? String(cs.service_date_local || cs.date_local || "") : "";
  const csState = cs && csDate === dLocal ? cs.state : null;
  const csHr = cs && csDate === dLocal ? hvParseHhmmHour(cs.local_time_hhmm) : null;

  const obsRow = (payload.recent_observed || []).find((r) => r && r.date_local === dLocal);
  const obs = obsRow ? obsRow[lift] : null;
  const firstOpenHr = obs ? hvParseHhmmHour(obs.first_open_local) : null;
  const lastEvHr = obs ? hvParseHhmmHour(obs.last_event_local) : null;

  if (csState && hvActualStatusMeta(csState) && csHr != null) {
    if (hrPt === csHr) return csState;
    if (firstOpenHr != null && hrPt >= firstOpenHr && hrPt < csHr) return "open";
    if (lastEvHr != null && obs?.state && hvActualStatusMeta(obs.state) && hrPt === lastEvHr) return obs.state;
    if (hrPt < csHr && csHr - hrPt <= 1 && (lastEvHr == null || hrPt > lastEvHr)) return csState;
  }

  if (obs && obs.state && hvActualStatusMeta(obs.state)) {
    if (lastEvHr != null && hrPt === lastEvHr) return obs.state;
    if (
      (obs.state === "closed_for_day" || obs.state === "wind_hold" || obs.state === "hold_unspecified" || obs.state === "closed_mechanical") &&
      !obs.first_open_local
    ) {
      return obs.state;
    }
    if (obs.state === "open" && firstOpenHr != null && hrPt >= firstOpenHr) {
      return "open";
    }
  }
  return null;
}

function hvFormatReadoutHtml(h, actualState = null) {
  if (!h) {
    return `
      <div class="readout-row"><span class="readout-item">Tap or drag chart to inspect hours</span></div>
      <div class="readout-row"><span class="readout-item readout-muted">—</span></div>
    `;
  }
  const hrPt = hvGetPtHour(h.t);
  const actualMeta = hvActualStatusMeta(actualState);
  const rightTag = actualMeta
    ? `<span class="readout-item" style="color:${actualMeta.solid}; font-weight:700;">${hvEsc(actualMeta.label)}</span>`
    : hrPt >= 8 && hrPt < 16
      ? ""
      : `<span class="readout-item readout-muted">After hrs</span>`;
  const sust = h.ws10 != null ? `${Math.round(Number(h.ws10))}` : "—";
  const gust = h.gust10 != null ? `${Math.round(Number(h.gust10))}` : "—";
  const dir = h.dir ? ` ${hvEsc(h.dir)}` : "";
  const snIn = h.sn_in != null && Number(h.sn_in) > 0.02 ? `${Number(h.sn_in).toFixed(1)}"` : null;
  const tempF = h.tf != null ? `${Math.round(Number(h.tf))}°F` : "—";
  const wxPart = [snIn, tempF, `${sust}/${gust} mph${dir}`].filter(Boolean).join(" · ");

  const timeCompact = hvFmtPtCompact(h.t).replace(",", "").replace(" AM", "a").replace(" PM", "p");

  return `
    <div class="readout-row">
      <span class="readout-group">
        <span class="readout-item"><span class="readout-time-badge">${hvEsc(timeCompact)} PT</span></span>
        <span class="readout-item">Any <strong style="color:var(--accent-r2)">${hvFmtPctInt(h.p_any)}</strong></span>
        <span class="readout-item">Wind <strong style="color:var(--accent-closure)">${hvFmtPctInt(h.p_wind)}</strong></span>
      </span>
      <span class="readout-item readout-muted">${h.src === "hrrr_3km" ? "HRRR 3km" : "GFS"}</span>
    </div>
    <div class="readout-row">
      <span class="readout-item">${wxPart}</span>
      ${rightTag}
    </div>
  `;
}

function hvRenderChart() {
  const svg = document.getElementById("hv-chart");
  const tooltip = document.getElementById("hv-tooltip");
  if (!svg) return;
  const p = hvState.payload;
  const lift = hvState.selectedLift;
  const info = p.lifts[lift];
  if (!info) return;

  hvSetText("hv-chart-title", `${info.name} — Hourly Hold Risk & Wind`);
  hvSetHtml(
    "hv-chart-legend",
    `
    <span class="legend-group legend-group-start">
      <span class="legend-group-label">Chance:</span>
      <span class="legend-item"><span class="legend-swatch" style="background:var(--accent-r2)"></span>Any hold</span>
      <span class="legend-item"><span class="legend-swatch" style="background:var(--accent-closure)"></span>Wind hold</span>
    </span>
    <span class="legend-item"><span class="legend-swatch" style="background:var(--ink-primary)"></span>Gust</span>
    <span class="legend-item"><span class="legend-swatch" style="background:none;border-top:2px dashed var(--ink-muted);height:0;"></span>Sust</span>
    <span class="legend-group">
      <span class="legend-group-label">Actual:</span>
      <span class="legend-item"><span class="legend-swatch bar" style="background:var(--accent-clear)"></span>Open</span>
      <span class="legend-item"><span class="legend-swatch bar" style="background:var(--accent-r2)"></span>Delay/Sched</span>
      <span class="legend-item"><span class="legend-swatch bar" style="background:var(--accent-closure)"></span>Hold/Closed</span>
    </span>
    `
  );
  hvSetHtml(
    "hv-chart-legend-bottom",
    `<span class="legend-item"><span class="legend-swatch band" style="background:var(--chart-night-swatch)"></span>After hrs (4p–8a)</span>`
  );

  const allHours = info.hourly || [];
  const nowMs = new Date(p.generated_at_utc).getTime();
  const zoom48 = hvState.chartZoom === "48h";
  const filtered = zoom48
    ? allHours.filter((h) => {
        const ms = new Date(h.t).getTime();
        return ms >= nowMs - 12 * 3600_000 && ms <= nowMs + 36 * 3600_000;
      })
    : allHours;
  const activeHours = filtered.length >= 2 ? filtered : allHours;

  const isMobile = hvIsMobileViewport();
  const W = isMobile ? 420 : 960;
  const pad = isMobile
    ? { top: 24, right: 12, bottom: 48, left: 38 }
    : { top: 28, right: 20, bottom: 54, left: 46 };
  const windH = isMobile ? 98 : 120;
  const probH = windH;
  const tierGap = isMobile ? 24 : 26;
  const H = pad.top + probH + tierGap + windH + pad.bottom;
  const plotW = W - pad.left - pad.right;
  const probTop = pad.top;
  const probBot = probTop + probH;
  const windTop = probBot + tierGap;
  const windBot = windTop + windH;

  if (!activeHours.length) {
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--ink-muted)" font-size="13">No hourly forecast points available.</text>`;
    hvSetHtml("hv-readout", `<span>No hourly forecast points available.</span>`);
    return;
  }

  const times = activeHours.map((h) => new Date(h.t).getTime());
  const tMin = times[0];
  const tMax = Math.max(times[times.length - 1], tMin + 3600_000);
  const xOf = (t) => pad.left + ((t - tMin) / (tMax - tMin)) * plotW;
  const yProb = (prob) => probTop + (1 - Math.max(0, Math.min(1, Number(prob || 0)))) * probH;
  const peakGust = Math.max(0, ...activeHours.map((h) => Number(h.gust10 || 0)), ...activeHours.map((h) => Number(h.ws10 || 0)));
  const maxWind = Math.max(60, Math.ceil(peakGust / 10) * 10);
  const yWind = (mph) => windTop + (1 - Math.max(0, Math.min(maxWind, Number(mph || 0))) / maxWind) * windH;
  const hrW = Math.max(2, (3600_000 / (tMax - tMin)) * plotW);

  const pathOf = (getter, yFn) => {
    let d = "";
    let penDown = false;
    activeHours.forEach((h, i) => {
      const val = getter(h);
      if (val == null || Number.isNaN(Number(val))) {
        penDown = false;
        return;
      }
      d += `${penDown ? "L" : "M"}${xOf(times[i]).toFixed(1)},${yFn(Number(val)).toFixed(1)} `;
      penDown = true;
    });
    return d.trim();
  };

  // Probability area under P(any hold)
  const validAnyPts = activeHours
    .map((h, i) => (h.p_any != null ? { x: xOf(times[i]), y: yProb(h.p_any) } : null))
    .filter(Boolean);
  const areaAny =
    validAnyPts.length >= 2
      ? validAnyPts.map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ") +
        ` L${validAnyPts[validAnyPts.length - 1].x.toFixed(1)},${yProb(0).toFixed(1)} L${validAnyPts[0].x.toFixed(1)},${yProb(0).toFixed(1)} Z`
      : "";

  // Filled band between sustained (ws10) and gust (gust10)
  const windBandPts = activeHours
    .map((h, i) => (h.ws10 != null && h.gust10 != null ? { x: xOf(times[i]), yLo: yWind(h.ws10), yHi: yWind(h.gust10) } : null))
    .filter(Boolean);
  const windBand =
    windBandPts.length >= 2
      ? windBandPts.map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.yHi.toFixed(1)}`).join(" ") +
        " " +
        windBandPts
          .slice()
          .reverse()
          .map((pt) => `L${pt.x.toFixed(1)},${pt.yLo.toFixed(1)}`)
          .join(" ") +
        " Z"
      : "";

  // Exact 08:00-16:00 PT ski-hours intervals and complementary after-hours intervals
  const dayRects = [];
  let dayStartMs = null;
  activeHours.forEach((h, i) => {
    const hrPt = hvGetPtHour(h.t);
    if (i === 0 && hrPt >= 8 && hrPt < 16) {
      dayStartMs = times[0];
    } else if (hrPt === 8) {
      dayStartMs = times[i];
    }
    if (hrPt === 16 && dayStartMs !== null) {
      dayRects.push([xOf(dayStartMs), xOf(times[i])]);
      dayStartMs = null;
    }
  });
  if (dayStartMs !== null) {
    dayRects.push([xOf(dayStartMs), pad.left + plotW]);
  }
  const nightRects = [];
  let clipCursor = pad.left;
  dayRects.forEach(([x1, x2]) => {
    if (x1 > clipCursor + 0.5) nightRects.push([clipCursor, x1]);
    clipCursor = x2;
  });
  if (clipCursor < pad.left + plotW - 0.5) {
    nightRects.push([clipCursor, pad.left + plotW]);
  }

  const clipDayMarkup = dayRects
    .map(([x1, x2]) => `<rect x="${x1.toFixed(1)}" y="${probTop - 2}" width="${Math.max(0, x2 - x1).toFixed(1)}" height="${windBot - probTop + 4}"/>`)
    .join("");
  const clipNightMarkup = nightRects
    .map(([x1, x2]) => `<rect x="${x1.toFixed(1)}" y="${probTop - 2}" width="${Math.max(0, x2 - x1).toFixed(1)}" height="${windBot - probTop + 4}"/>`)
    .join("");
  const nightLayer = nightRects
    .map(([x1, x2]) => `<rect x="${x1.toFixed(1)}" y="${probTop}" width="${Math.max(1.5, x2 - x1).toFixed(1)}" height="${windBot - probTop}" fill="var(--chart-night)"/>`)
    .join("");

  const pAnyPath = pathOf((h) => h.p_any, yProb);
  const pWindPath = pathOf((h) => h.p_wind, yProb);
  const gustPath = pathOf((h) => h.gust10, yWind);
  const sustPath = pathOf((h) => h.ws10, yWind);

  // Exact PT midnight and noon gridlines
  const midnightLines = [];
  const noonLines = [];
  activeHours.forEach((h, i) => {
    const hrPt = hvGetPtHour(h.t);
    const x = xOf(times[i]);
    if (hrPt === 0) {
      midnightLines.push({ x });
    } else if (hrPt === 12) {
      noonLines.push({ x, dayLabel: isMobile && !zoom48 ? hvFmtPtWeekday(h.t) : hvFmtPtAxis(h.t) });
    }
  });
  const showMicroTimeTicks = !isMobile || zoom48;
  const xNow = Math.max(pad.left, Math.min(pad.left + plotW, xOf(nowMs)));
  const xGfs = xOf(nowMs + 48 * 3600_000);
  const probTicks = [0, 0.25, 0.5, 0.75, 1.0];
  const windTicks = [];
  for (let w = 0; w <= maxWind; w += 20) windTicks.push(w);
  const dayLabelY = windBot + (showMicroTimeTicks ? (isMobile ? 33 : 37) : 25);
  const pastLabel = zoom48 ? "Past 12h" : nowMs - tMin > 16 * 3600_000 ? "Past 24h" : "Past 12h";

  // Actual observed lift status per hour + contiguous segments (mirrors Sierra Pass chart)
  const actualStates = activeHours.map((h) => hvResolveActualState(h, lift, p, nowMs));
  const actualSegs = [];
  activeHours.forEach((h, i) => {
    const st = actualStates[i];
    const meta = hvActualStatusMeta(st);
    if (!meta) return;
    const x1 = xOf(times[i]);
    const rawX2 = Math.min(pad.left + plotW, x1 + hrW);
    const x2 = xNow > pad.left ? Math.min(rawX2, Math.max(x1 + 2, xNow)) : rawX2;
    const prev = actualSegs[actualSegs.length - 1];
    if (prev && prev.key === meta.key && Math.abs(x1 - prev.x2) <= hrW * 0.6) {
      prev.x2 = x2;
    } else {
      actualSegs.push({ key: meta.key, meta, x1, x2 });
    }
  });

  const washLayer = actualSegs
    .map((s) => {
      if (!s.meta.wash) return "";
      return `<rect x="${s.x1.toFixed(1)}" y="${probTop}" width="${Math.max(2, s.x2 - s.x1).toFixed(1)}" height="${probH}" fill="${s.meta.wash}"/>`;
    })
    .join("");

  const ribbonH = isMobile ? 8 : 9;
  const ribbonY = probBot - ribbonH / 2;
  const pastSkiTrackLayer = dayRects
    .map(([x1, x2]) => {
      const rx1 = Math.max(pad.left, x1);
      const rx2 = Math.min(xNow, x2);
      if (rx2 - rx1 <= 2) return "";
      return `<rect x="${rx1.toFixed(1)}" y="${ribbonY}" width="${(rx2 - rx1).toFixed(1)}" height="${ribbonH}" fill="var(--chart-ribbon-track)" fill-opacity="0.45" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="3 3" rx="3"/>`;
    })
    .join("");
  const ribbonLayer =
    pastSkiTrackLayer +
    actualSegs
      .map(
        (s) =>
          `<rect x="${s.x1.toFixed(1)}" y="${ribbonY}" width="${Math.max(3, s.x2 - s.x1).toFixed(1)}" height="${ribbonH}" fill="${s.meta.solid}" rx="2"/>`
      )
      .join("");

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = `
    <defs>
      <clipPath id="hv-clip-day">${clipDayMarkup}</clipPath>
      <clipPath id="hv-clip-night">${clipNightMarkup}</clipPath>
      <linearGradient id="hvAnyFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--accent-r2)" stop-opacity="0.20"/>
        <stop offset="100%" stop-color="var(--accent-r2)" stop-opacity="0.01"/>
      </linearGradient>
    </defs>

    <!-- Past backdrop -->
    ${
      xNow > pad.left + 4
        ? `<rect x="${pad.left}" y="${probTop}" width="${(xNow - pad.left).toFixed(1)}" height="${windBot - probTop}" fill="var(--chart-past-tint)"/>`
        : ""
    }
    ${
      xNow - pad.left >= 44
        ? `<text x="${((pad.left + xNow) / 2).toFixed(1)}" y="15" text-anchor="middle" fill="var(--ink-muted)" font-size="${isMobile ? 9.5 : 10.5}" font-weight="600" font-family="JetBrains Mono, monospace">${pastLabel}</text>`
        : ""
    }

    <!-- Day 3-7 GFS uncertainty region -->
    ${
      xGfs < pad.left + plotW
        ? `<rect x="${Math.max(pad.left, xGfs).toFixed(1)}" y="${probTop}" width="${Math.max(0, pad.left + plotW - Math.max(pad.left, xGfs)).toFixed(1)}" height="${windBot - probTop}" fill="var(--chart-nwp-tint)"/>
           <text x="${(isMobile ? pad.left + plotW - 4 : Math.min(pad.left + plotW - 4, Math.max(pad.left + 8, xGfs + 4))).toFixed(1)}" y="15" text-anchor="${isMobile ? "end" : "start"}" fill="var(--ink-muted)" font-size="${isMobile ? 9.5 : 10.5}" font-family="JetBrains Mono, monospace">${isMobile ? "Day 3–7 (GFS)" : "Day 3–7 (GFS — wider timing)"}</text>`
        : ""
    }

    <!-- After-hours overnight shading -->
    ${nightLayer}

    <!-- Soft vertical wash for actual observed lift holds / delays -->
    ${washLayer}

    <!-- Top tier gridlines: Hold probability -->
    ${probTicks
      .map(
        (t) => `
        <line x1="${pad.left}" y1="${yProb(t).toFixed(1)}" x2="${pad.left + plotW}" y2="${yProb(t).toFixed(1)}" stroke="var(--chart-grid)" stroke-width="1"/>
        <text x="${pad.left - 7}" y="${(yProb(t) + 3.5).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="${isMobile ? 10 : 11}" font-family="JetBrains Mono, monospace">${Math.round(t * 100)}%</text>
      `
      )
      .join("")}

    <!-- Bottom tier gridlines: Wind speed (mph) -->
    <text x="${pad.left + 4}" y="${(windTop - 6).toFixed(1)}" fill="var(--ink-muted)" font-size="${isMobile ? 9 : 10}" font-weight="600" font-family="JetBrains Mono, monospace">10m Wind (mph)</text>
    ${windTicks
      .map(
        (w) => `
        <line x1="${pad.left}" y1="${yWind(w).toFixed(1)}" x2="${pad.left + plotW}" y2="${yWind(w).toFixed(1)}" stroke="var(--chart-grid)" stroke-width="1"/>
        <text x="${pad.left - 7}" y="${(yWind(w) + 3.5).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="${isMobile ? 10 : 11}" font-family="JetBrains Mono, monospace">${w}</text>
      `
      )
      .join("")}

    <!-- 35 mph operational gust reference -->
    <line x1="${pad.left}" y1="${yWind(35).toFixed(1)}" x2="${pad.left + plotW}" y2="${yWind(35).toFixed(1)}" stroke="var(--chart-diagonal)" stroke-width="1" stroke-dasharray="4 3"/>
    <text x="${(pad.left + plotW - 4).toFixed(1)}" y="${(yWind(35) - 4).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="9.5" font-family="JetBrains Mono, monospace">35 mph</text>

    <!-- Noon & Midnight shared vertical gridlines -->
    ${noonLines
      .map(
        (d) => `
        <line x1="${d.x.toFixed(1)}" y1="${probTop}" x2="${d.x.toFixed(1)}" y2="${windBot}" stroke="var(--chart-noon)" stroke-width="1" stroke-dasharray="3 3"/>
        ${
          showMicroTimeTicks
            ? `<text x="${d.x.toFixed(1)}" y="${(windBot + 16).toFixed(1)}" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5" font-family="JetBrains Mono, monospace">12p</text>`
            : ""
        }
        <text x="${d.x.toFixed(1)}" y="${dayLabelY.toFixed(1)}" text-anchor="middle" fill="var(--ink-secondary)" font-size="${isMobile ? 10.5 : 11}" font-family="Inter, sans-serif" font-weight="600">${hvEsc(d.dayLabel)}</text>
      `
      )
      .join("")}
    ${midnightLines
      .map(
        (d) => `
        <line x1="${d.x.toFixed(1)}" y1="${probTop}" x2="${d.x.toFixed(1)}" y2="${(windBot + 6).toFixed(1)}" stroke="var(--chart-midnight)" stroke-width="1.2"/>
        ${
          showMicroTimeTicks
            ? `<text x="${d.x.toFixed(1)}" y="${(windBot + 16).toFixed(1)}" text-anchor="middle" fill="var(--ink-secondary)" font-size="9.5" font-weight="600" font-family="JetBrains Mono, monospace">12a</text>`
            : ""
        }
      `
      )
      .join("")}

    <!-- After-hours muted & thinner series (16:00-08:00 PT) -->
    <g clip-path="url(#hv-clip-night)">
      ${areaAny ? `<path d="${areaAny}" fill="var(--accent-r2)" fill-opacity="0.05"/>` : ""}
      <path d="${pAnyPath}" fill="none" stroke="var(--accent-r2)" stroke-width="1.2" stroke-opacity="0.34" stroke-linejoin="round"/>
      <path d="${pWindPath}" fill="none" stroke="var(--accent-closure)" stroke-width="1.2" stroke-opacity="0.34" stroke-linejoin="round"/>
      ${windBand ? `<path d="${windBand}" fill="var(--accent-snow)" fill-opacity="0.45"/>` : ""}
      <path d="${gustPath}" fill="none" stroke="var(--ink-primary)" stroke-width="1.2" stroke-opacity="0.34" stroke-linejoin="round"/>
      <path d="${sustPath}" fill="none" stroke="var(--ink-muted)" stroke-width="1.1" stroke-opacity="0.38" stroke-dasharray="4 3" stroke-linejoin="round"/>
    </g>

    <!-- Ski-hours full-strength series (08:00-16:00 PT) -->
    <g clip-path="url(#hv-clip-day)">
      ${areaAny ? `<path d="${areaAny}" fill="url(#hvAnyFill)"/>` : ""}
      <path d="${pAnyPath}" fill="none" stroke="var(--accent-r2)" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="${pWindPath}" fill="none" stroke="var(--accent-closure)" stroke-width="2.1" stroke-linejoin="round"/>
      ${windBand ? `<path d="${windBand}" fill="var(--accent-snow)"/>` : ""}
      <path d="${gustPath}" fill="none" stroke="var(--ink-primary)" stroke-width="2.0" stroke-linejoin="round"/>
      <path d="${sustPath}" fill="none" stroke="var(--ink-muted)" stroke-width="1.7" stroke-dasharray="4 3" stroke-linejoin="round"/>
    </g>

    <!-- Actual observed lift status ribbon along 0% baseline -->
    ${ribbonLayer}

    <!-- NOW marker -->
    ${
      nowMs >= tMin && nowMs <= tMax
        ? (() => {
            const nearRight = xNow > pad.left + plotW - (isMobile ? 135 : 155);
            const tx = nearRight ? xNow - 5 : xNow + 5;
            const anchor = nearRight ? "end" : "start";
            return `<line x1="${xNow.toFixed(1)}" y1="${probTop - 5}" x2="${xNow.toFixed(1)}" y2="${(windBot + 4).toFixed(1)}" stroke="var(--ink-primary)" stroke-width="1.5" stroke-dasharray="4 3"/>
              <text x="${tx.toFixed(1)}" y="15" text-anchor="${anchor}" fill="var(--ink-primary)" font-size="${isMobile ? 9.5 : 10.5}" font-weight="700" font-family="JetBrains Mono, monospace">${hvEsc(hvFmtPtMarker(p.generated_at_utc))}</text>`;
          })()
        : ""
    }

    <!-- Interactive crosshair, moving top time tag & highlight dots -->
    <line id="hv-crosshair" x1="0" y1="${probTop}" x2="0" y2="${windBot}" stroke="var(--ink-primary)" stroke-opacity="0.85" stroke-width="1.5" visibility="hidden"/>
    <circle id="hv-dot-any" r="4.3" fill="var(--accent-r2)" stroke="var(--chart-dot-stroke)" stroke-width="1.5" visibility="hidden"/>
    <circle id="hv-dot-wind" r="4.0" fill="var(--accent-closure)" stroke="var(--chart-dot-stroke)" stroke-width="1.5" visibility="hidden"/>
    <circle id="hv-dot-gust" r="4.0" fill="var(--ink-primary)" stroke="var(--chart-dot-stroke)" stroke-width="1.5" visibility="hidden"/>
    <circle id="hv-dot-sust" r="3.8" fill="var(--ink-muted)" stroke="var(--chart-dot-stroke)" stroke-width="1.5" visibility="hidden"/>
    <g id="hv-tag" visibility="hidden" style="pointer-events:none;">
      <rect id="hv-tag-rect" x="0" y="${isMobile ? 2 : 3}" width="${isMobile ? 66 : 76}" height="${probTop - (isMobile ? 6 : 8)}" rx="2" fill="var(--control-active-bg)"/>
      <polygon id="hv-tag-tri" points="0,0 0,0 0,0" fill="var(--control-active-bg)"/>
      <text id="hv-tag-text" x="0" y="${isMobile ? 14.5 : 16.5}" text-anchor="middle" fill="var(--control-active-ink)" font-size="${isMobile ? 9.5 : 10.5}" font-weight="700" font-family="JetBrains Mono, monospace"></text>
    </g>
    <rect id="hv-hit" x="${pad.left}" y="${probTop}" width="${plotW}" height="${windBot - probTop + 8}" fill="transparent" style="cursor:crosshair;"/>
  `;

  // Initialize mobile readout strip with nearest hour to NOW
  let defaultIdx = 0;
  let defaultDist = Infinity;
  for (let i = 0; i < times.length; i++) {
    const dist = Math.abs(times[i] - nowMs);
    if (dist < defaultDist) {
      defaultDist = dist;
      defaultIdx = i;
    }
  }
  const hvReadoutEl = document.getElementById("hv-readout");
  hvSetHtml("hv-readout", hvFormatReadoutHtml(activeHours[defaultIdx], actualStates[defaultIdx]));
  if (hvReadoutEl) hvReadoutEl.classList.remove("is-active");

  const hit = document.getElementById("hv-hit");
  const crosshair = document.getElementById("hv-crosshair");
  const tagGroup = document.getElementById("hv-tag");
  const tagRect = document.getElementById("hv-tag-rect");
  const tagTri = document.getElementById("hv-tag-tri");
  const tagText = document.getElementById("hv-tag-text");
  const tagW = isMobile ? 66 : 76;
  const tagBottomY = (isMobile ? 2 : 3) + (probTop - (isMobile ? 6 : 8));
  const dotAny = document.getElementById("hv-dot-any");
  const dotWind = document.getElementById("hv-dot-wind");
  const dotGust = document.getElementById("hv-dot-gust");
  const dotSust = document.getElementById("hv-dot-sust");

  const setDot = (dot, cx, val, yFn) => {
    if (!dot) return;
    if (val != null && !Number.isNaN(Number(val))) {
      dot.setAttribute("cx", cx.toFixed(1));
      dot.setAttribute("cy", yFn(Number(val)).toFixed(1));
      dot.setAttribute("visibility", "visible");
    } else {
      dot.setAttribute("visibility", "hidden");
    }
  };

  const inspectClientX = (clientX, showHoverTooltip) => {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const mx = (clientX - rect.left) * (W / rect.width);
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
    const h = activeHours[bestIdx];
    const actualSt = actualStates[bestIdx];
    const cx = xOf(times[bestIdx]);
    crosshair.setAttribute("x1", cx.toFixed(1));
    crosshair.setAttribute("x2", cx.toFixed(1));
    crosshair.setAttribute("visibility", "visible");

    if (tagGroup && tagRect && tagTri && tagText) {
      const pillX = Math.max(pad.left, Math.min(pad.left + plotW - tagW, cx - tagW / 2));
      const triCx = Math.max(pillX + 5, Math.min(pillX + tagW - 5, cx));
      tagRect.setAttribute("x", pillX.toFixed(1));
      tagTri.setAttribute(
        "points",
        `${(triCx - 4).toFixed(1)},${tagBottomY} ${(triCx + 4).toFixed(1)},${tagBottomY} ${triCx.toFixed(1)},${probTop}`
      );
      tagText.setAttribute("x", (pillX + tagW / 2).toFixed(1));
      tagText.textContent = hvFmtPtCompact(h.t).replace(",", "").replace(" AM", "a").replace(" PM", "p");
      tagGroup.setAttribute("visibility", "visible");
    }

    setDot(dotAny, cx, h.p_any, yProb);
    setDot(dotWind, cx, h.p_wind, yProb);
    setDot(dotGust, cx, h.gust10, yWind);
    setDot(dotSust, cx, h.ws10, yWind);
    hvSetHtml("hv-readout", hvFormatReadoutHtml(h, actualSt));
    if (hvReadoutEl) hvReadoutEl.classList.add("is-active");

    if (showHoverTooltip && tooltip) {
      const hrPt = hvGetPtHour(h.t);
      const opsSuffix = hrPt >= 8 && hrPt < 16 ? "" : " (After hrs)";
      const srcLabel = h.src === "hrrr_3km" ? "HRRR 3km" : "GFS";
      const sustStr = h.ws10 != null ? `${Number(h.ws10).toFixed(1)}` : "—";
      const gustStr = h.gust10 != null ? `${Number(h.gust10).toFixed(1)}` : "—";
      const w80Str = h.ws80 != null ? `${Number(h.ws80).toFixed(1)}` : "—";
      const xwStr = h.xw80 != null ? `${Number(h.xw80).toFixed(1)}` : "—";
      const snStr = h.sn_in != null ? `${Number(h.sn_in).toFixed(2)}"` : "—";
      const tfStr = h.tf != null ? `${Math.round(Number(h.tf))}°F` : "—";
      const actualMeta = hvActualStatusMeta(actualSt);
      const actualRow = actualMeta
        ? `<div class="tooltip-row"><span>Actual Status</span><strong style="color:${actualMeta.solid}">${hvEsc(actualMeta.label)}</strong></div>`
        : "";

      tooltip.innerHTML = `
        <div class="tooltip-time">${hvEsc(hvFmtPtShort(h.t))} · ${srcLabel}${opsSuffix}</div>
        ${actualRow}
        <div class="tooltip-row"><span>Any Hold Chance</span><strong>${hvFmtPct(h.p_any)}</strong></div>
        <div class="tooltip-row"><span>Wind Hold Chance</span><strong>${hvFmtPct(h.p_wind)}</strong></div>
        <div class="tooltip-row"><span>Sust / Gust (10m)</span><strong>${sustStr} / ${gustStr} mph ${hvEsc(h.dir || "")}</strong></div>
        <div class="tooltip-row"><span>80m / Xwind</span><strong>${w80Str} / ${xwStr} mph</strong></div>
        <div class="tooltip-row"><span>Snow / Temp</span><strong>${snStr} · ${tfStr}</strong></div>
      `;
      const px = (cx / W) * rect.width;
      const placeLeft = px > rect.width * 0.65;
      tooltip.style.left = `${placeLeft ? px - 230 : px + 14}px`;
      tooltip.style.top = `${Math.max(32, Math.round((pad.top / H) * rect.height) + 6)}px`;
      tooltip.classList.add("visible");
    }
  };

  const onLeave = () => {
    crosshair.setAttribute("visibility", "hidden");
    if (tagGroup) tagGroup.setAttribute("visibility", "hidden");
    [dotAny, dotWind, dotGust, dotSust].forEach((d) => d && d.setAttribute("visibility", "hidden"));
    if (tooltip) tooltip.classList.remove("visible");
    if (hvReadoutEl) hvReadoutEl.classList.remove("is-active");
  };

  hit.addEventListener("mousemove", (ev) => inspectClientX(ev.clientX, true));
  hit.addEventListener("click", (ev) => inspectClientX(ev.clientX, !hvIsMobileViewport()));
  hit.addEventListener("mouseleave", onLeave);
  hit.addEventListener(
    "touchstart",
    (ev) => {
      if (ev.touches && ev.touches[0]) inspectClientX(ev.touches[0].clientX, false);
    },
    { passive: true }
  );
  hit.addEventListener(
    "touchmove",
    (ev) => {
      if (ev.touches && ev.touches[0]) inspectClientX(ev.touches[0].clientX, false);
    },
    { passive: true }
  );
}

function hvRenderTable() {
  const info = hvState.payload.lifts[hvState.selectedLift];
  if (!info) return;
  hvSetText("hv-table-title", `${info.name} — Recent Observed & 7-Day Breakdown`);

  const renderCells = (d) => `
        <td class="hv-num ${hvProbClass(d.p_wind_hold)}">${hvFmtPct(d.p_wind_hold)}</td>
        <td class="hv-num ${hvProbClass(d.p_any_hold)}">${hvFmtPct(d.p_any_hold)}</td>
        <td>${hvRiskBadge(d.risk_tier)}</td>
        <td class="hv-num">${d.ws10_max_mph != null ? `${Number(d.ws10_max_mph).toFixed(1)} mph` : "—"}</td>
        <td class="hv-num ${hvGustClass(d.gust10_max_mph)}">${d.gust10_max_mph != null ? `${Number(d.gust10_max_mph).toFixed(1)} mph` : "—"}</td>
        <td class="hv-num">${d.ws80_max_mph != null ? `${Number(d.ws80_max_mph).toFixed(1)}` : "—"}</td>
        <td class="hv-num">${d.crosswind_80m_mph != null ? `${Number(d.crosswind_80m_mph).toFixed(1)}` : "—"}</td>
        <td style="font-family:var(--font-mono);">${hvEsc(d.wind_dir_cardinal || "—")}</td>
        <td class="hv-num">${Number(d.hrs_gust_ge_35 ?? 0)}</td>
        <td class="hv-num">${d.snow_24h_in != null ? `${Number(d.snow_24h_in).toFixed(1)}"` : "—"}</td>
        <td class="hv-num">${d.temp_mean_f != null ? `${Math.round(Number(d.temp_mean_f))}°F` : "—"}</td>`;

  const pastRows = (info.past_days || []).map((d) => {
    const statusHtml = d.observed
      ? hvObsChipHtml(d.observed)
      : `<span class="hv-src-pill" title="No @HVconditions status tweet recorded">No report</span>`;
    return `
      <tr class="hv-row-past">
        <td style="white-space:nowrap;font-weight:600;">${hvEsc(hvFmtDateShort(d.date_local))}</td>
        <td>${statusHtml}</td>
        ${renderCells(d)}
      </tr>`;
  }).join("");

  const forecastRows = (info.days || []).map((d, idx) => {
    if (idx === 0) {
      const obsHtml = d.observed ? hvObsChipHtml(d.observed) : `<span style="color:var(--ink-muted);">—</span>`;
      return `
      <tr class="hv-row-today">
        <td style="white-space:nowrap;font-weight:700;">${hvEsc(hvFmtDateShort(d.date_local))} <span class="hv-src-pill hv-src-hrrr">Today</span></td>
        <td>${obsHtml}</td>
        ${renderCells(d)}
      </tr>`;
    }
    return `
      <tr>
        <td style="white-space:nowrap;font-weight:600;">${hvEsc(hvFmtDateShort(d.date_local))}</td>
        <td><span style="color:var(--ink-muted);">—</span></td>
        ${renderCells(d)}
      </tr>`;
  }).join("");

  hvSetHtml("hv-table-body", pastRows + forecastRows);
}

function hvRenderHistory() {
  const panel = document.getElementById("hv-history-panel");
  const hs = hvState.payload.historical_summary;
  if (!panel || !hs || !hs.seasons || !hs.seasons.length) {
    if (panel) panel.hidden = true;
    return;
  }
  panel.hidden = false;

  const ov = hs.overall || {};
  hvSetText(
    "hv-history-subtitle",
    `${ov.n_winters || 8} winters (${ov.season_range || "2018-19..2025-26"}): Gondola held on ${hvFmtPct(ov.gondola_any_rate)} of days (${ov.gondola_any_holds}/${ov.gondola_days}) · Sky held on ${hvFmtPct(ov.sky_any_rate)} (${ov.sky_any_holds}/${ov.sky_days}).`
  );

  // 1. Empirical hold rate by HRRR ridge gust bucket
  const gustCards = HV_LIFTS.map((lift) => {
    const info = hvState.payload.lifts[lift];
    const buckets = (hs.by_gust_bucket && hs.by_gust_bucket[lift]) || [];
    const barColor = lift === "gondola" ? "var(--accent-r2)" : "var(--accent-closure)";
    const rowsHtml = buckets.map((b) => {
      const pct = b.rate != null ? Math.round(Number(b.rate) * 100) : 0;
      const holds = Number(b.holds) || 0;
      const days = Number(b.days) || 0;
      return `
        <div class="hv-cal-row">
          <span>${hvEsc(b.bucket)} mph</span>
          <div class="hv-cal-track">
            <div class="hv-cal-obs" style="width:${pct}%;background:${barColor};"></div>
          </div>
          <span style="text-align:right;">${pct}% (${holds}/${days})</span>
        </div>`;
    }).join("");
    return `
      <div class="hv-bench-card">
        <div class="hv-bench-title">
          <span>${hvEsc(info ? info.name : lift)} — Hold Rate by Peak Gust</span>
        </div>
        <div class="hv-cal-row hv-cal-head">
          <span>Peak Gust</span>
          <span>Hold Rate</span>
          <span style="text-align:right;">% (holds/days)</span>
        </div>
        ${rowsHtml}
      </div>`;
  }).join("");
  hvSetHtml("hv-gust-history", gustCards);

  // 2. Monthly hold-rate chips (Nov-Apr)
  const monthHtml = (hs.by_month || []).map((m) => `
    <div class="hv-month-chip">
      <div class="hv-month-name">${hvEsc(m.label)}</div>
      <div class="hv-month-val"><span style="color:var(--accent-r2);">G</span> ${hvFmtPctInt(m.gondola_any_rate)}</div>
      <div class="hv-month-val"><span style="color:var(--accent-closure);">S</span> ${hvFmtPctInt(m.sky_any_rate)}</div>
    </div>`).join("");
  hvSetHtml("hv-month-strip", monthHtml);

  // 3. Season-by-season table
  const seasonRows = (hs.seasons || []).map((s) => `
    <tr>
      <td style="font-weight:600;white-space:nowrap;">${hvEsc(s.season)}${s.season === "2019-20" ? ' <span class="hv-src-pill" title="Season ended Mar 14 due to COVID-19">COVID</span>' : ""}</td>
      <td class="hv-num">${Number(s.gondola_days) || 0}</td>
      <td class="hv-num">${Number(s.gondola_any_holds) || 0} (${Number(s.gondola_wind_holds) || 0} wind)</td>
      <td class="hv-num ${hvProbClass(s.gondola_any_rate || 0)}">${hvFmtPct(s.gondola_any_rate)}</td>
      <td class="hv-num">${Number(s.sky_days) || 0}</td>
      <td class="hv-num">${Number(s.sky_any_holds) || 0} (${Number(s.sky_wind_holds) || 0} wind)</td>
      <td class="hv-num ${hvProbClass(s.sky_any_rate || 0)}">${hvFmtPct(s.sky_any_rate)}</td>
    </tr>`).join("");
  hvSetHtml("hv-seasons-body", seasonRows);
}

function hvSyncLiftPicker() {
  document.querySelectorAll("#hv-lift-picker .seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-lift") === hvState.selectedLift);
  });
}

function hvSyncZoomButtons() {
  document.querySelectorAll("#hv-zoom-picker .seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-zoom") === hvState.chartZoom);
  });
}

function hvSelectLift(lift) {
  if (!HV_LIFTS.includes(lift)) return;
  hvState.selectedLift = lift;
  hvSyncLiftPicker();
  if (hvState.payload) {
    hvRenderLiftTabs();
    hvRenderMobileLiftTabs();
    hvRenderMobileHeroCard();
    hvRenderChart();
    hvRenderTable();
  }
}

function hvBindEvents() {
  document.querySelectorAll("#hv-lift-picker .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      hvSelectLift(btn.getAttribute("data-lift") || "gondola");
    });
  });
  document.querySelectorAll("#hv-zoom-picker .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      hvState.chartZoom = btn.getAttribute("data-zoom") === "48h" ? "48h" : "7d";
      hvSyncZoomButtons();
      if (hvState.payload) hvRenderChart();
    });
  });
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    if (!hvState.payload) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => hvRenderChart(), 150);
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
    hvRenderLiveBanner();
    hvRenderLiftTabs();
    hvRenderMobileLiftTabs();
    hvRenderMobileHeroCard();
    hvRenderChart();
    hvRenderTable();
    hvRenderHistory();
  } catch (err) {
    if (loadingEl) loadingEl.hidden = true;
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = `Unable to load Heavenly lift forecast data: ${err.message}`;
    }
  }
}

hvInit();
