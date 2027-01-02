/* Sierra Pass Outlook — Zero-Build Static Frontend */

const ROUTES = ["I-80", "US-50", "SR-88"];

const ROUTE_TO_SLUG = {
  "I-80": "i80",
  "US-50": "us50",
  "SR-88": "sr88",
};

const ROUTE_DEFAULT_NAMES = {
  "I-80": "Donner Summit",
  "US-50": "Echo Summit",
  "SR-88": "Carson Spur & Pass",
};

const CALTRANS_ROAD_URLS = {
  "I-80": "https://roads.dot.ca.gov/roadscell.php?roadnumber=80",
  "US-50": "https://roads.dot.ca.gov/roadscell.php?roadnumber=50",
  "SR-88": "https://roads.dot.ca.gov/roadscell.php?roadnumber=88",
};

const NWS_FORECAST_META = {
  "I-80": {
    lat: 39.318,
    lon: -120.329,
    stoZone: "CAZ133",
    revZone: "CAZ072",
    place: "Donner Summit CA",
  },
  "US-50": {
    lat: 38.828,
    lon: -120.045,
    stoZone: "CAZ136",
    revZone: "CAZ072",
    place: "Echo Summit CA",
  },
  "SR-88": {
    lat: 38.694,
    lon: -119.988,
    stoZone: "CAZ136",
    revZone: "CAZ072",
    place: "Carson Pass CA",
  },
};

function nwsForecastUrl(route) {
  const m = NWS_FORECAST_META[route];
  if (!m) return "https://www.weather.gov/";
  return `https://forecast.weather.gov/MapClick.php?lat=${m.lat}&lon=${m.lon}`;
}

function nwsAlertUrl(route, alert) {
  const m = NWS_FORECAST_META[route];
  if (!m) return "https://www.weather.gov/";
  const warnzone = /Reno/i.test(alert?.headline || "") ? m.revZone : m.stoZone;
  const params = new URLSearchParams({
    warnzone,
    local_place1: m.place,
    product1: alert?.event || "Hazardous Weather Outlook",
    lat: String(m.lat),
    lon: String(m.lon),
  });
  return `https://forecast.weather.gov/showsigwx.php?${params.toString()}`;
}

const mobileMediaQuery =
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(max-width: 680px)")
    : null;

function isMobileViewport() {
  return mobileMediaQuery ? mobileMediaQuery.matches : false;
}

function parseRouteParam(raw) {
  if (!raw) return null;
  const key = String(raw).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (key === "i80" || key === "80" || key === "donner" || key === "donnerpass" || key === "donnersummit") {
    return "I-80";
  }
  if (key === "us50" || key === "50" || key === "echo" || key === "echopass" || key === "echosummit") {
    return "US-50";
  }
  if (key === "sr88" || key === "ca88" || key === "88" || key === "carson" || key === "carsonpass" || key === "carsonspur") {
    return "SR-88";
  }
  return null;
}

function readUrlState() {
  const params = new URLSearchParams(window.location.search);
  const hashClean = (window.location.hash || "").replace(/^#/, "").trim();

  const rawPass = params.get("pass") || params.get("route") || hashClean || "";
  const route =
    parseRouteParam(params.get("pass")) ||
    parseRouteParam(params.get("route")) ||
    parseRouteParam(hashClean) ||
    "I-80";

  const segParam = (params.get("segment") || "").trim().toLowerCase();
  const rawClean = rawPass.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const sr88Segment =
    segParam === "pass" || (!segParam && rawClean === "carsonpass") ? "pass" : "spur";

  const viewParam = (params.get("view") || "").trim().toLowerCase();
  const activeTab =
    viewParam === "verification" || viewParam === "verify" || hashClean.toLowerCase() === "verification"
      ? "verification"
      : "outlook";

  const themeParam = (params.get("theme") || "").trim().toLowerCase();
  const themeOverride = themeParam === "dark" || themeParam === "light" ? themeParam : null;

  return { route, sr88Segment, activeTab, themeOverride };
}

function applyThemeOverride(themeOverride) {
  if (themeOverride === "dark" || themeOverride === "light") {
    document.documentElement.setAttribute("data-theme", themeOverride);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}

const initialUrlState = readUrlState();
applyThemeOverride(initialUrlState.themeOverride);

const state = {
  latest: null,
  verification: null,
  activeTab: initialUrlState.activeTab,
  selectedRoute: initialUrlState.route,
  verifRoute: initialUrlState.route,
  sr88Segment: initialUrlState.sr88Segment,
  themeOverride: initialUrlState.themeOverride,
  outlookZoom: isMobileViewport() ? "48h" : "7d",
  userPickedZoom: false,
  replayTarget: "r2",
  replayLead: "0-24h",
};

const fmtPct = (v) => (v == null || Number.isNaN(v) ? "—" : `${Math.round(v * 100)}%`);
const fmtPct1 = (v) => (v == null || Number.isNaN(v) ? "—" : `${(v * 100).toFixed(1)}%`);
const fmtNum = (v, d = 3) => (v == null || Number.isNaN(v) ? "—" : Number(v).toFixed(d));

function formatPstShort(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return (
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(d) + " PST"
  );
}

function formatPstCompact(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    hour: "numeric",
    hour12: true,
  })
    .format(d)
    .replace(" AM", "a")
    .replace(" PM", "p");
}

function formatPstMarkerTime(iso) {
  if (!iso) return "";
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(new Date(iso))
    .replace(":00", "")
    .replace(" AM", "am")
    .replace(" PM", "pm");
  return `Last update at ${formatted}`;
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

function formatPstWeekday(iso) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
  }).format(new Date(iso));
}

function getPstHour(iso) {
  return (
    Number(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Los_Angeles",
        hour: "numeric",
        hour12: false,
      }).format(new Date(iso))
    ) % 24
  );
}

function badgeMeta(badge) {
  switch (badge) {
    case "OPEN":
      return { label: "OPEN", cls: "status-open" };
    case "R-1":
    case "R-2":
    case "R-3":
      return { label: "CHAIN", cls: "status-r2" };
    case "AVY_CLOSED":
    case "WX_CLOSED":
    case "CLOSED":
    case "ACCIDENT_CLOSED":
      return { label: "CLOSED", cls: "status-closed" };
    default:
      return { label: badge || "UNKNOWN", cls: "status-accident" };
  }
}

function isClosedBadge(badge) {
  return badge === "AVY_CLOSED" || badge === "WX_CLOSED" || badge === "CLOSED" || badge === "ACCIDENT_CLOSED";
}

function actualStatusColor(badge, segment = null) {
  switch (badge) {
    case "OPEN":
      return { solid: "var(--accent-clear)", wash: null };
    case "R-1":
    case "R-2":
    case "R-3":
      return { solid: "var(--accent-r2)", wash: "var(--chart-wash-r2)" };
    case "AVY_CLOSED":
    case "WX_CLOSED":
    case "CLOSED":
    case "ACCIDENT_CLOSED":
      if (segment === "pass") {
        return { solid: "var(--accent-pass)", wash: "var(--chart-wash-pass)" };
      }
      return { solid: "var(--accent-closure)", wash: "var(--chart-wash-closed)" };
    default:
      return null;
  }
}

function sr88LiveSegmentBadge(liveStatus, segment) {
  if (!liveStatus) return "UNKNOWN";
  const explicit = segment === "spur" ? liveStatus.spur_badge : liveStatus.pass_badge;
  if (explicit) return explicit;
  const segClosed = segment === "spur" ? Boolean(liveStatus.carson_spur_closed) : Boolean(liveStatus.carson_pass_closed);
  if (segClosed) {
    if (liveStatus.has_avalanche_closure && (segment === "spur" || !liveStatus.carson_spur_closed)) {
      return "AVY_CLOSED";
    }
    if (liveStatus.has_weather_closure) return "WX_CLOSED";
    return "CLOSED";
  }
  const cl = liveStatus.chain_level;
  if (cl === "R-1" || cl === "R-2" || cl === "R-3") return cl;
  if (liveStatus.badge === "OPEN" || liveStatus.badge === "R-1" || liveStatus.badge === "R-2" || liveStatus.badge === "R-3") {
    return liveStatus.badge;
  }
  return liveStatus.badge === "UNKNOWN" ? "UNKNOWN" : "OPEN";
}

function sr88HourlySegmentBadge(h, segment) {
  if (!h) return null;
  const explicit = segment === "spur" ? h.actual_spur_badge : h.actual_pass_badge;
  if (explicit) return explicit;
  if (!h.actual_badge) return null;
  const flag = segment === "spur" ? h.actual_spur : h.actual_pass;
  if (flag === 1) {
    if (segment === "pass" && h.actual_badge === "AVY_CLOSED" && h.actual_spur === 1) {
      return "WX_CLOSED";
    }
    return isClosedBadge(h.actual_badge) ? h.actual_badge : "WX_CLOSED";
  }
  if (flag === 0 && isClosedBadge(h.actual_badge)) {
    return h.actual_r2 ? "R-2" : "OPEN";
  }
  return h.actual_badge;
}

function sr88BlockObservedBadge(b, segment) {
  if (!b || b.period === "forecast") return null;
  const explicit = segment === "spur" ? b.observed_spur_status : b.observed_pass_status;
  return explicit ?? b.observed_status ?? null;
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function setHtml(id, html) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
  return el;
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
  return el;
}

function syncUrlAndTitle() {
  const route = state.activeTab === "verification" ? state.verifRoute : state.selectedRoute;
  const slug = ROUTE_TO_SLUG[route] || "i80";
  const params = new URLSearchParams();
  params.set("pass", slug);
  if (route === "SR-88" && state.sr88Segment === "pass") {
    params.set("segment", "pass");
  }
  if (state.activeTab === "verification") {
    params.set("view", "verification");
  }
  if (state.themeOverride) {
    params.set("theme", state.themeOverride);
  }
  const nextUrl = `${window.location.pathname}?${params.toString()}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl !== currentUrl) {
    window.history.replaceState(null, "", nextUrl);
  }

  const brand = document.getElementById("brand-home");
  if (brand) {
    brand.setAttribute("href", `?pass=${slug}`);
  }

  const passName = state.latest?.corridors?.[route]?.pass_name || ROUTE_DEFAULT_NAMES[route] || route;
  const suffix = state.activeTab === "verification" ? " · Verification" : "";
  document.title = `${route} ${passName}${suffix} — Sierra Pass Outlook`;
}

function syncVerifCorridorButtons() {
  document.querySelectorAll("#verif-corridor-picker .seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.route === state.verifRoute);
  });
}

function syncZoomButtons() {
  document.querySelectorAll("#outlook-zoom-picker .seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.zoom === state.outlookZoom);
  });
}

function syncSr88SegmentPickers() {
  const sr88 = state.latest?.corridors?.["SR-88"];
  const spurBadge = sr88LiveSegmentBadge(sr88?.live_status, "spur");
  const passBadge = sr88LiveSegmentBadge(sr88?.live_status, "pass");
  const spurDot = actualStatusColor(spurBadge, "spur")?.solid || "var(--accent-accident)";
  const passDot = actualStatusColor(passBadge, "pass")?.solid || "var(--accent-accident)";
  const spurShort = shortActualLabel(spurBadge);
  const passShort = shortActualLabel(passBadge);

  const configs = [
    { id: "outlook-segment-picker", visible: state.selectedRoute === "SR-88", fullNames: false },
    { id: "replay-segment-picker", visible: state.verifRoute === "SR-88", fullNames: true },
  ];

  configs.forEach(({ id, visible, fullNames }) => {
    const picker = document.getElementById(id);
    if (!picker) return;
    picker.hidden = !visible;
    picker.querySelectorAll(".seg-btn").forEach((btn) => {
      const seg = btn.dataset.segment === "pass" ? "pass" : "spur";
      const isActive = state.sr88Segment === seg;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
      const dot = seg === "spur" ? spurDot : passDot;
      const label = seg === "spur" ? (fullNames ? "Carson Spur" : "Spur") : fullNames ? "Carson Pass" : "Pass";
      const statusTxt = seg === "spur" ? spurShort : passShort;
      const statusHtml = statusTxt && statusTxt !== "—" && statusTxt !== "UNKNOWN" ? `<span class="seg-status">${escapeHtml(statusTxt)}</span>` : "";
      btn.innerHTML = `<span class="seg-dot" style="background:${dot}" aria-hidden="true"></span><span>${label}</span>${statusHtml}`;
    });
  });
}

function selectSr88Segment(segment, { updateUrl = true } = {}) {
  const next = segment === "pass" ? "pass" : "spur";
  if (state.sr88Segment === next) return;
  state.sr88Segment = next;
  if (updateUrl) {
    syncUrlAndTitle();
  }
  syncSr88SegmentPickers();
  if (state.latest && state.selectedRoute === "SR-88") {
    renderOutlookDetail();
  }
  if (state.activeTab === "verification" && state.verification && state.verifRoute === "SR-88") {
    renderVerificationView();
  }
}

function selectCorridor(route, { updateUrl = true } = {}) {
  if (!ROUTES.includes(route)) return;
  state.selectedRoute = route;
  state.verifRoute = route;
  syncVerifCorridorButtons();
  syncSr88SegmentPickers();
  if (updateUrl) {
    syncUrlAndTitle();
  }
  if (state.latest) {
    renderCorridorTabs();
    renderMobilePassTabs();
    renderMobileHeroCard();
    renderOutlookDetail();
  }
  if (state.activeTab === "verification" && state.verification) {
    renderVerificationView();
  }
}

function setTab(tab, { updateUrl = true } = {}) {
  state.activeTab = tab === "verification" ? "verification" : "outlook";
  const viewOut = document.getElementById("view-outlook");
  const viewVer = document.getElementById("view-verification");
  if (viewOut) viewOut.hidden = state.activeTab !== "outlook";
  if (viewVer) viewVer.hidden = state.activeTab !== "verification";

  const linkVer = document.getElementById("link-verification");
  if (linkVer) {
    const slug = ROUTE_TO_SLUG[state.selectedRoute] || "i80";
    if (state.activeTab === "verification") {
      linkVer.textContent = "← Back to 7-Day Outlook";
      linkVer.setAttribute("href", `?pass=${slug}`);
    } else {
      linkVer.textContent = "Predictions vs. Actuals";
      linkVer.setAttribute("href", `?pass=${slug}&view=verification`);
    }
  }

  if (updateUrl) {
    syncUrlAndTitle();
  }
  if (state.activeTab === "verification") {
    syncVerifCorridorButtons();
    syncSr88SegmentPickers();
    renderVerificationView();
  } else if (state.latest) {
    renderOutlookDetail();
  }
}

function corridorSummaryMetrics(route, c) {
  const nowIso = state.latest.generated_at_utc;
  const future24 = (c.hourly || []).filter((h) => h.t >= nowIso && (h.lh ?? 0) <= 36);
  const slice = future24.length ? future24 : (c.hourly || []).slice(0, 24);
  const peakR2 = slice.length ? Math.max(...slice.map((h) => h.p_r2 || 0)) : 0;
  const peakWx = slice.length ? Math.max(...slice.map((h) => h.p_wx || 0)) : 0;
  const totalSnowIn = (c.hourly || []).reduce((acc, h) => acc + (h.sn_cm || 0), 0) / 2.54;

  return { peakR2, peakWx, totalSnowIn };
}

/* ---------- VIEW 1: 7-DAY OUTLOOK ---------- */

function renderHeaderMeta() {
  const updated = formatPstShort(state.latest.generated_at_utc);
  setHtml("header-meta", `<span>Updated <strong>${escapeHtml(updated)}</strong></span>`);
  setHtml("mobile-meta-bar", `<span>Updated <strong>${escapeHtml(updated)}</strong></span>`);
}

function renderMobilePassTabs() {
  const wrap = document.getElementById("mobile-pass-tabs");
  if (!wrap || !state.latest) return;

  wrap.innerHTML = ROUTES.map((route) => {
    const c = state.latest.corridors[route];
    if (!c) return "";
    const badge = c.live_status?.badge;
    const dotColor = actualStatusColor(badge)?.solid || "var(--accent-accident)";
    const isActive = state.selectedRoute === route;
    return `
      <button
        type="button"
        class="mobile-pass-tab ${isActive ? "active" : ""}"
        role="tab"
        aria-selected="${isActive ? "true" : "false"}"
        data-route="${route}"
      >
        <span class="status-dot" style="background:${dotColor}" aria-hidden="true"></span>
        <span>${route}</span>
      </button>
    `;
  }).join("");

  wrap.querySelectorAll(".mobile-pass-tab").forEach((btn) => {
    btn.addEventListener("click", () => selectCorridor(btn.dataset.route));
  });
}

function highwayShieldSvg(route) {
  if (route === "I-80") {
    return `<svg viewBox="0 0 40 40" aria-hidden="true">
      <path d="M5 7 C13 10 27 10 35 7 C37 20 31 32 20 37 C9 32 3 20 5 7 Z" fill="#1d4ed8" stroke="var(--border-strong)" stroke-width="1.3"/>
      <path d="M5.6 7.5 C13 10.3 27 10.3 34.4 7.5 L35.2 13.2 L4.8 13.2 Z" fill="#c53b27"/>
      <text x="20" y="28.5" text-anchor="middle" fill="#ffffff" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="14">80</text>
    </svg>`;
  }
  if (route === "US-50") {
    return `<svg viewBox="0 0 40 40" aria-hidden="true">
      <path d="M7 6 H33 L35 12 C34 25 28 33 20 36 C12 33 6 25 5 12 Z" fill="var(--bg-subtle)" stroke="var(--ink-primary)" stroke-width="1.8"/>
      <line x1="6" y1="13" x2="34" y2="13" stroke="var(--ink-primary)" stroke-width="1.2"/>
      <text x="20" y="11" text-anchor="middle" fill="var(--ink-muted)" font-family="JetBrains Mono, monospace" font-weight="700" font-size="5.8">US</text>
      <text x="20" y="28.5" text-anchor="middle" fill="var(--ink-primary)" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="14">50</text>
    </svg>`;
  }
  return `<svg viewBox="0 0 40 40" aria-hidden="true">
    <path d="M20 4 C27 4 34 10 34 18 C34 28 28 35 20 37 C12 35 6 28 6 18 C6 10 13 4 20 4 Z" fill="#19744d" stroke="var(--border-strong)" stroke-width="1.3"/>
    <text x="20" y="12.5" text-anchor="middle" fill="#e2f7ec" font-family="JetBrains Mono, monospace" font-weight="700" font-size="5.6">CA</text>
    <text x="20" y="28.5" text-anchor="middle" fill="#ffffff" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="14">88</text>
  </svg>`;
}

function renderMobileHeroCard() {
  const wrap = document.getElementById("mobile-hero-card");
  if (!wrap || !state.latest) return;
  const route = state.selectedRoute;
  const c = state.latest.corridors[route];
  if (!c) return;

  const bm = badgeMeta(c.live_status?.badge);
  const caltransUrl = CALTRANS_ROAD_URLS[route] || "https://roads.dot.ca.gov/";
  const { peakR2, peakWx, totalSnowIn } = corridorSummaryMetrics(route, c);

  wrap.innerHTML = `
    <div class="card-top">
      <div class="hero-title-group">
        <span class="highway-shield compact">${highwayShieldSvg(route)}</span>
        <div>
          <div class="route-code">${route} <span class="pass-elev">${Number(c.elevation_ft).toLocaleString()} ft</span></div>
          <div class="pass-name">${escapeHtml(c.pass_name)}</div>
        </div>
      </div>
      <a class="status-badge ${bm.cls}" href="${caltransUrl}" target="_blank" rel="noopener noreferrer" title="View official live Caltrans road conditions for ${route}">
        ${escapeHtml(bm.label)}<span class="status-ext-arrow" aria-hidden="true">↗</span>
      </a>
    </div>
    <div class="card-metrics card-metrics-split" style="margin-top:9px;">
      <div class="metric-group">
        <span class="metric-mini-label">Peak Chance (24h)</span>
        <div class="metric-pair">
          <span class="metric-pair-item">Chain <strong class="metric-mini-value ${peakR2 >= 0.5 ? "high-r2" : ""}">${fmtPct(peakR2)}</strong></span>
          <span class="metric-pair-item">Closure <strong class="metric-mini-value ${peakWx >= 0.25 ? "high-cls" : ""}">${fmtPct(peakWx)}</strong></span>
        </div>
      </div>
      <div class="metric-mini metric-snow">
        <span class="metric-mini-label">7-Day Snow</span>
        <span class="metric-mini-value">${totalSnowIn.toFixed(0)}"</span>
      </div>
    </div>
  `;
}

function renderCorridorTabs() {
  const wrap = document.getElementById("corridor-tabs");
  if (!wrap || !state.latest) return;

  wrap.innerHTML = ROUTES.map((route) => {
    const c = state.latest.corridors[route];
    if (!c) return "";
    const bm = badgeMeta(c.live_status?.badge);
    const caltransUrl = CALTRANS_ROAD_URLS[route] || "https://roads.dot.ca.gov/";
    const { peakR2, peakWx, totalSnowIn } = corridorSummaryMetrics(route, c);
    const isSelected = state.selectedRoute === route;

    return `
      <div
        class="corridor-tab ${isSelected ? "is-selected" : ""}"
        role="tab"
        aria-selected="${isSelected ? "true" : "false"}"
        aria-controls="outlook-detail-panel"
        tabindex="${isSelected ? "0" : "-1"}"
        data-route="${route}"
        id="tab-pass-${route}"
      >
        <span class="highway-shield">${highwayShieldSvg(route)}</span>
        <div class="tab-body">
          <div class="tab-row-top">
            <span class="tab-pass-title">${escapeHtml(ROUTE_DEFAULT_NAMES[route] || c.pass_name)}</span>
            <a class="status-badge ${bm.cls}" href="${caltransUrl}" target="_blank" rel="noopener noreferrer" title="View official live Caltrans road conditions for ${route}">
              ${escapeHtml(bm.label)}<span class="status-ext-arrow" aria-hidden="true">↗</span>
            </a>
          </div>
          <div class="tab-metrics tab-metrics-split">
            <div class="tab-metric-group">
              <span class="tab-metric-label">Peak Chance (24h)</span>
              <div class="tab-metric-values">
                <span>Chain <strong class="${peakR2 >= 0.5 ? "high-r2" : ""}">${fmtPct(peakR2)}</strong></span>
                <span>Closure <strong class="${peakWx >= 0.25 ? "high-cls" : ""}">${fmtPct(peakWx)}</strong></span>
              </div>
            </div>
            <div class="tab-metric-group tab-metric-snow">
              <span class="tab-metric-label">7-Day Snow</span>
              <div class="tab-metric-values"><strong>${totalSnowIn.toFixed(0)}"</strong></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join("");

  const tabs = Array.from(wrap.querySelectorAll(".corridor-tab"));
  tabs.forEach((tab, idx) => {
    const pick = () => selectCorridor(tab.dataset.route);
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
        selectCorridor(tabs[nextIdx].dataset.route);
        document.getElementById(`tab-pass-${tabs[nextIdx].dataset.route}`)?.focus();
      }
    });
  });
}

function renderOutlookDetail() {
  const route = state.selectedRoute;
  const c = state.latest.corridors[route];
  if (!c) return;

  const nwsUrl = nwsForecastUrl(route);
  setText("detail-title", `${route} — ${c.pass_name} (${Number(c.elevation_ft).toLocaleString()} ft)`);
  setHtml(
    "detail-subtitle",
    `Based on <a class="subtitle-link" href="${escapeHtml(nwsUrl)}" target="_blank" rel="noopener noreferrer" title="View official NWS 7-day point forecast for ${escapeHtml(route)} ${escapeHtml(c.pass_name)}">NWS forecast<span class="status-ext-arrow" aria-hidden="true">↗</span></a> issued ${escapeHtml(formatPstShort(c.forecast_issued_at_utc))}`
  );
  syncZoomButtons();
  syncSr88SegmentPickers();

  // Unified legend below chart (predictions, weather, actual status ribbon, and day/night bands)
  const isSr88 = route === "SR-88";
  const seg = state.sr88Segment;
  setHtml(
    "outlook-chart-legend",
    `
    <span class="legend-group legend-group-start">
      <span class="legend-group-label">Chance:</span>
      <span class="legend-item"><span class="legend-swatch" style="background:var(--accent-r2)"></span>Chain</span>
      ${
        isSr88
          ? `<span class="legend-item" style="${seg === "spur" ? "font-weight:700;color:var(--ink-primary);" : "opacity:0.55;"}"><span class="legend-swatch" style="background:var(--accent-closure)"></span>Spur Closure</span>
             <span class="legend-item" style="${seg === "pass" ? "font-weight:700;color:var(--ink-primary);" : "opacity:0.55;"}"><span class="legend-swatch" style="background:none;border-top:2px dashed var(--accent-pass);height:0;"></span>Pass Closure</span>`
          : `<span class="legend-item"><span class="legend-swatch" style="background:var(--accent-closure)"></span>Closure</span>`
      }
    </span>
    <span class="legend-item"><span class="legend-swatch bar" style="background:var(--accent-snow-swatch); border:1px solid var(--accent-snow-stroke);"></span>6h Snow</span>
    <span class="legend-item"><span class="legend-swatch" style="background:none;border-top:2px dashed var(--accent-temp);height:0;"></span>Temp (°F)</span>
    <span class="legend-group">
      <span class="legend-group-label">Actual:</span>
      <span class="legend-item"><span class="legend-swatch bar" style="background:var(--accent-clear)"></span>Open</span>
      <span class="legend-item"><span class="legend-swatch bar" style="background:var(--accent-r2)"></span>Chain</span>
      ${
        isSr88
          ? `<span class="legend-item"><span class="legend-swatch bar" style="background:var(--accent-closure)"></span>Spur Closed</span>
             <span class="legend-item"><span class="legend-swatch bar" style="background:var(--accent-pass)"></span>Pass Closed</span>`
          : `<span class="legend-item"><span class="legend-swatch bar" style="background:var(--accent-closure)"></span>Closed</span>`
      }
    </span>
    <span class="legend-group">
      <span class="legend-item"><span class="legend-swatch band" style="background:var(--chart-day-swatch)"></span>Day (6a–6p)</span>
      <span class="legend-item"><span class="legend-swatch band" style="background:var(--chart-night-swatch)"></span>Night</span>
    </span>
  `
  );

  renderOutlookChart(route, c);
  renderBlocksTable(route, c);
  renderMobileBlocksList(route, c);
  renderLiveBulletin(route, c);
  renderHistoricalDelays(route, c);
}

function shortActualLabel(badge) {
  switch (badge) {
    case "OPEN":
      return "OPEN";
    case "R-1":
    case "R-2":
    case "R-3":
      return "CHAIN";
    case "AVY_CLOSED":
    case "WX_CLOSED":
    case "CLOSED":
    case "ACCIDENT_CLOSED":
      return "CLOSED";
    default:
      return badge || "—";
  }
}

function pst6hBlockStartMs(iso) {
  const ms = new Date(iso).getTime();
  const hrPst = getPstHour(iso);
  return ms - (hrPst % 6) * 3600_000;
}

function formatOutlookReadoutHtml(h, isSr88, snow6hIn = null, isPast = false, sr88Seg = "spur") {
  if (!h) {
    return `
      <div class="readout-row"><span class="readout-item">Tap or drag chart to inspect hours</span></div>
      <div class="readout-row"><span class="readout-item readout-muted">—</span></div>
    `;
  }
  const tempF = h.tc != null ? `${Math.round((h.tc * 9) / 5 + 32)}°` : "—";
  const gustMph = h.g_kmh != null ? `${Math.round(h.g_kmh / 1.60934)}mph` : "—";
  const snIn = snow6hIn != null && snow6hIn >= 0.05 ? `${snow6hIn.toFixed(1)}"` : null;
  const obsBadge = isSr88 ? sr88HourlySegmentBadge(h, sr88Seg) : h.actual_badge;
  const obsPrefix = isSr88 && obsBadge ? (sr88Seg === "spur" ? "Spur " : "Pass ") : "";
  const statusTag = obsBadge
    ? `<span class="readout-item" style="color:${actualStatusColor(obsBadge, isSr88 ? sr88Seg : null)?.solid || "var(--ink-primary)"}; font-weight:700;">${obsPrefix}${escapeHtml(shortActualLabel(obsBadge))}</span>`
    : isPast
      ? `<span class="readout-item readout-muted">No obs</span>`
      : "";
  const clsPart = isSr88
    ? `<span class="readout-item" style="${sr88Seg === "spur" ? "" : "opacity:0.55;"}">Spur <strong style="color:var(--accent-closure)">${fmtPct(h.p_spur)}</strong></span><span class="readout-item" style="${sr88Seg === "pass" ? "" : "opacity:0.55;"}">Pass <strong style="color:var(--accent-pass)">${fmtPct(h.p_pass)}</strong></span>`
    : `<span class="readout-item">Closure <strong style="color:var(--accent-closure)">${fmtPct(h.p_wx)}</strong></span>`;
  const wxPart = [snIn, tempF, gustMph].filter(Boolean).join(" ");
  const timeLabel = `${formatPstCompact(h.t)} PST`;

  return `
    <div class="readout-row">
      <span class="readout-item"><span class="readout-time-badge">${escapeHtml(timeLabel)}</span></span>
      ${statusTag}
    </div>
    <div class="readout-row">
      <span class="readout-group">
        <span class="readout-item">Chain <strong style="color:var(--accent-r2)">${fmtPct(h.p_r2)}</strong></span>
        ${clsPart}
      </span>
      <span class="readout-item">${escapeHtml(wxPart)}</span>
    </div>
  `;
}

function renderOutlookChart(route, corridor) {
  const svg = document.getElementById("outlook-chart");
  const tooltip = document.getElementById("outlook-tooltip");
  if (!svg) return;

  // Merge past_24h (actual + historical pre-hour predictions) with future forecast hours seamlessly across NOW
  const byTime = new Map();
  const nowMs = new Date(state.latest.generated_at_utc).getTime();
  const cutoffMs = nowMs - 24 * 3600_000;

  (corridor.hourly || []).forEach((h) => {
    const ms = new Date(h.t).getTime();
    if (ms >= cutoffMs) {
      byTime.set(h.t, { ...h });
    }
  });
  (corridor.past_24h || []).forEach((p) => {
    const ms = new Date(p.t).getTime();
    if (ms < cutoffMs) return;
    const existing = byTime.get(p.t) || {};
    byTime.set(p.t, { ...existing, ...p });
  });

  const allHours = Array.from(byTime.values()).sort((a, b) => a.t.localeCompare(b.t));
  const zoom48 = state.outlookZoom === "48h";
  const hours = zoom48
    ? allHours.filter((h) => {
        const ms = new Date(h.t).getTime();
        return ms >= nowMs - 12 * 3600_000 && ms <= nowMs + 36 * 3600_000;
      })
    : allHours;
  const activeHours = hours.length >= 2 ? hours : allHours;

  const isSr88 = route === "SR-88";
  const sr88Seg = state.sr88Segment;
  const isMobile = isMobileViewport();
  const W = isMobile ? 420 : 960;
  const pad = isMobile
    ? { top: 24, right: 34, bottom: 48, left: 38 }
    : { top: 28, right: 44, bottom: 54, left: 46 };
  const wxH = isMobile ? 102 : 120;
  const probH = wxH;
  const tierGap = isSr88 ? (isMobile ? 46 : 50) : isMobile ? 24 : 28;
  const H = pad.top + probH + tierGap + wxH + pad.bottom;
  const plotW = W - pad.left - pad.right;
  const probTop = pad.top;
  const probBot = probTop + probH;
  const wxTop = probBot + tierGap;
  const wxBot = wxTop + wxH;

  if (!activeHours.length) {
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--ink-muted)" font-size="13">No hourly forecast points available.</text>`;
    setHtml("outlook-readout", `<span>No hourly forecast points available.</span>`);
    return;
  }

  const times = activeHours.map((h) => new Date(h.t).getTime());
  const tMin = times[0];
  const tMax = Math.max(times[times.length - 1], tMin + 3600_000);
  const xOf = (t) => pad.left + ((t - tMin) / (tMax - tMin)) * plotW;
  const yProb = (p) => probTop + (1 - Math.max(0, Math.min(1, p))) * probH;
  const hrW = Math.max(2, (3600_000 / (tMax - tMin)) * plotW);

  // Aggregate snow into exact 6-hour PST blocks (00-06, 06-12, 12-18, 18-24) so each 6h window is a single bar
  const snowBlocksByStart = new Map();
  allHours.forEach((h) => {
    const startMs = pst6hBlockStartMs(h.t);
    let blk = snowBlocksByStart.get(startMs);
    if (!blk) {
      blk = { startMs, endMs: startMs + 6 * 3600_000, snowIn: 0 };
      snowBlocksByStart.set(startMs, blk);
    }
    blk.snowIn += (h.sn_cm || 0) / 2.54;
  });
  const visibleSnowBlocks = Array.from(snowBlocksByStart.values())
    .filter((b) => b.endMs > tMin && b.startMs < tMax && b.snowIn >= 0.05)
    .sort((a, b) => a.startMs - b.startMs);

  // Bottom tier Left Y-axis: 6-hour snow total (in), 3 equal intervals (4 clean ticks)
  const peakSn6 = visibleSnowBlocks.length ? Math.max(...visibleSnowBlocks.map((b) => b.snowIn)) : 0;
  const snowStep = [2, 3, 4, 5, 6, 8, 10, 12].find((s) => 3 * s >= Math.max(6, peakSn6 * 1.05)) || 12;
  const maxSn6 = 3 * snowStep;
  const ySnow = (inches) => wxTop + (1 - Math.max(0, Math.min(maxSn6, inches)) / maxSn6) * wxH;

  // Bottom tier Right Y-axis: Summit temperature (°F), 3 equal intervals aligned to the exact same 4 gridlines
  const validTempsF = activeHours.filter((h) => h.tc != null).map((h) => (h.tc * 9) / 5 + 32);
  let tempMinF = 10;
  let tempMaxF = 40;
  if (validTempsF.length) {
    const lo = Math.min(...validTempsF);
    const hi = Math.max(...validTempsF);
    const base5 = Math.floor((lo - 2) / 5) * 5;
    const tempStep = [5, 10, 15, 20].find((s) => base5 + 3 * s >= hi + 2) || 20;
    tempMinF = base5;
    tempMaxF = tempMinF + 3 * tempStep;
  }
  const yTemp = (f) => {
    const norm = Math.max(0, Math.min(1, (f - tempMinF) / (tempMaxF - tempMinF)));
    return wxTop + (1 - norm) * wxH;
  };
  const showFreezeLine = validTempsF.length > 0 && 32 > tempMinF + 1 && 32 < tempMaxF - 1;
  const yFreeze = yTemp(32);

  const isPastPt = (i) => times[i] <= nowMs;
  const isFutPt = (i) => times[i] > nowMs;
  const pathOf = (getter, yMapper = yProb, filterFn = null) => {
    let d = "";
    let penDown = false;
    activeHours.forEach((h, i) => {
      if (filterFn && !filterFn(i)) {
        penDown = false;
        return;
      }
      const val = getter(h);
      if (val == null || Number.isNaN(val)) {
        penDown = false;
        return;
      }
      d += `${penDown ? "L" : "M"}${xOf(times[i]).toFixed(1)},${yMapper(val).toFixed(1)} `;
      penDown = true;
    });
    return d.trim();
  };
  const areaOf = (getter, filterFn = null) => {
    const segs = [];
    let cur = [];
    activeHours.forEach((h, i) => {
      const val = getter(h);
      const ok = (!filterFn || filterFn(i)) && val != null && !Number.isNaN(val);
      if (ok) {
        cur.push({ x: xOf(times[i]), y: yProb(val) });
      } else if (cur.length) {
        if (cur.length >= 2) segs.push(cur);
        cur = [];
      }
    });
    if (cur.length >= 2) segs.push(cur);
    const y0 = yProb(0).toFixed(1);
    return segs
      .map(
        (pts) =>
          pts.map((pt, j) => `${j === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ") +
          ` L${pts[pts.length - 1].x.toFixed(1)},${y0} L${pts[0].x.toFixed(1)},${y0} Z`
      )
      .join(" ");
  };
  const tempPath = validTempsF.length >= 2 ? pathOf((h) => (h.tc != null ? (h.tc * 9) / 5 + 32 : null), yTemp) : "";

  const areaR2Past = areaOf((h) => h.p_r2, isPastPt);
  const areaR2Fut = areaOf((h) => h.p_r2, isFutPt);
  const pathR2Past = pathOf((h) => h.p_r2, yProb, isPastPt);
  const pathR2Fut = pathOf((h) => h.p_r2, yProb, isFutPt);
  const pathWxPast = isSr88 ? pathOf((h) => h.p_spur, yProb, isPastPt) : pathOf((h) => h.p_wx, yProb, isPastPt);
  const pathWxFut = isSr88 ? pathOf((h) => h.p_spur, yProb, isFutPt) : pathOf((h) => h.p_wx, yProb, isFutPt);
  const pathPassPast = isSr88 ? pathOf((h) => h.p_pass, yProb, isPastPt) : "";
  const pathPassFut = isSr88 ? pathOf((h) => h.p_pass, yProb, isFutPt) : "";

  // Exact PST midnight (day start) and noon (12p) shared vertical gridlines
  const midnightLines = [];
  const noonLines = [];
  activeHours.forEach((h, i) => {
    const hrPst = getPstHour(h.t);
    const x = xOf(times[i]);
    if (hrPst === 0) {
      midnightLines.push({ x, label: formatPstAxis(h.t) });
    } else if (hrPst === 12) {
      noonLines.push({
        x,
        dayLabel: isMobile && !zoom48 ? formatPstWeekday(h.t) : formatPstAxis(h.t),
      });
    }
  });
  const showMicroTimeTicks = !isMobile || zoom48;

  // Contiguous PST daytime (6am–6pm) and nighttime (6pm–6am) bands, aligned flush with 6h snow blocks
  const daySegs = [];
  const nightSegs = [];
  activeHours.forEach((h, i) => {
    const hrPst = getPstHour(h.t);
    const isDay = hrPst >= 6 && hrPst < 18;
    const arr = isDay ? daySegs : nightSegs;
    const x1 = xOf(times[i]);
    const x2 = Math.min(pad.left + plotW, x1 + hrW);
    const prev = arr[arr.length - 1];
    if (prev && Math.abs(x1 - prev.x2) <= hrW * 0.6) {
      prev.x2 = x2;
    } else {
      arr.push({ x1, x2 });
    }
  });
  const dayNightLayer =
    daySegs
      .map((s) => {
        const w = Math.max(1.5, s.x2 - s.x1).toFixed(1);
        const x = s.x1.toFixed(1);
        return `<rect x="${x}" y="${probTop}" width="${w}" height="${probH}" fill="var(--chart-day)"/>
                <rect x="${x}" y="${wxTop}" width="${w}" height="${wxH}" fill="var(--chart-day)"/>`;
      })
      .join("") +
    nightSegs
      .map((s) => {
        const w = Math.max(1.5, s.x2 - s.x1).toFixed(1);
        const x = s.x1.toFixed(1);
        return `<rect x="${x}" y="${probTop}" width="${w}" height="${probH}" fill="var(--chart-night)"/>
                <rect x="${x}" y="${wxTop}" width="${w}" height="${wxH}" fill="var(--chart-night)"/>`;
      })
      .join("");

  const xNow = Math.max(pad.left, Math.min(pad.left + plotW, xOf(nowMs)));

  // Group contiguous observed actual-status hours into clean segments
  const buildActualSegs = (badgeFn) => {
    const segs = [];
    activeHours.forEach((h, i) => {
      const badge = badgeFn(h);
      if (!badge) return;
      const key = shortActualLabel(badge);
      const x1 = xOf(times[i]);
      const rawX2 = Math.min(pad.left + plotW, x1 + hrW);
      const x2 = xNow > pad.left ? Math.min(rawX2, Math.max(x1 + 2, xNow)) : rawX2;
      const prev = segs[segs.length - 1];
      if (prev && prev.key === key && Math.abs(x1 - prev.x2) <= hrW * 0.6) {
        prev.x2 = x2;
      } else {
        segs.push({ key, badge, x1, x2 });
      }
    });
    return segs;
  };

  const actualSegs = isSr88
    ? buildActualSegs((h) => sr88HourlySegmentBadge(h, sr88Seg))
    : buildActualSegs((h) => h.actual_badge);
  const spurActualSegs = isSr88 ? buildActualSegs((h) => sr88HourlySegmentBadge(h, "spur")) : [];
  const passActualSegs = isSr88 ? buildActualSegs((h) => sr88HourlySegmentBadge(h, "pass")) : [];

  const xDay3 = xOf(nowMs + 72 * 3600_000);
  const probTicks = [0, 0.25, 0.5, 0.75, 1.0];
  const wxNormTicks = [0, 1 / 3, 2 / 3, 1];
  const pastLabel = zoom48 ? "Past 12h" : "Past 24h";

  const barGap = isMobile ? 1.5 : 2.2;
  const snowBars = visibleSnowBlocks
    .map((b) => {
      const rawX1 = Math.max(pad.left, xOf(b.startMs));
      const rawX2 = Math.min(pad.left + plotW, xOf(b.endMs));
      const bw = Math.max(3, rawX2 - rawX1 - barGap);
      const bx = rawX1 + (rawX2 - rawX1 - bw) / 2;
      const yTop = ySnow(b.snowIn);
      const bh = Math.max(2, wxBot - yTop);
      return `<rect x="${bx.toFixed(1)}" y="${(wxBot - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="var(--accent-snow)" stroke="var(--accent-snow-stroke)" stroke-width="1" rx="2"/>`;
    })
    .join("");

  // Soft vertical wash behind probability curves (segment-aware on SR-88)
  const washLayer = actualSegs
    .map((s) => {
      const col = actualStatusColor(s.badge, isSr88 ? sr88Seg : null);
      if (!col || !col.wash) return "";
      return `<rect x="${s.x1.toFixed(1)}" y="${probTop}" width="${Math.max(2, s.x2 - s.x1).toFixed(1)}" height="${probH}" fill="${col.wash}"/>`;
    })
    .join("");

  const pastTrackW = Math.max(0, xNow - pad.left);
  let ribbonLayer = "";
  if (isSr88) {
    const spurActive = sr88Seg === "spur";
    const passActive = sr88Seg === "pass";
    const trackH = 6;
    const spurY = probBot + 8;
    const passY = probBot + 17;
    const labelSize = isMobile ? 8.5 : 9.2;
    const renderDualTrack = (segs, segName, y, isFocused) => {
      const op = isFocused ? "1" : "0.32";
      const lblFill = isFocused ? "var(--ink-primary)" : "var(--ink-muted)";
      const lblWeight = isFocused ? "700" : "500";
      const lblText = segName === "spur" ? "Spur" : "Pass";
      return `
        <text x="${pad.left - 7}" y="${(y + trackH - 0.5).toFixed(1)}" text-anchor="end" fill="${lblFill}" font-size="${labelSize}" font-weight="${lblWeight}" font-family="JetBrains Mono, monospace">${lblText}</text>
        ${
          pastTrackW > 2
            ? `<rect x="${pad.left}" y="${y}" width="${pastTrackW.toFixed(1)}" height="${trackH}" fill="var(--chart-ribbon-track)" fill-opacity="${isFocused ? "0.5" : "0.25"}" stroke="var(--border-strong)" stroke-opacity="${isFocused ? "0.8" : "0.35"}" stroke-width="0.9" stroke-dasharray="3 3" rx="2"/>`
            : ""
        }
        ${segs
          .map((s) => {
            const col = actualStatusColor(s.badge, segName);
            if (!col) return "";
            return `<rect x="${s.x1.toFixed(1)}" y="${y}" width="${Math.max(3, s.x2 - s.x1).toFixed(1)}" height="${trackH}" fill="${col.solid}" fill-opacity="${op}" rx="1.8"/>`;
          })
          .join("")}
      `;
    };
    ribbonLayer =
      renderDualTrack(spurActualSegs, "spur", spurY, spurActive) +
      renderDualTrack(passActualSegs, "pass", passY, passActive);
  } else {
    const ribbonH = isMobile ? 8 : 9;
    const ribbonY = probBot - ribbonH / 2;
    ribbonLayer = `
      ${
        pastTrackW > 2
          ? `<rect x="${pad.left}" y="${ribbonY}" width="${pastTrackW.toFixed(1)}" height="${ribbonH}" fill="var(--chart-ribbon-track)" fill-opacity="0.45" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="3 3" rx="3"/>`
          : ""
      }
      ${actualSegs
        .map((s) => {
          const col = actualStatusColor(s.badge);
          if (!col) return "";
          return `<rect x="${s.x1.toFixed(1)}" y="${ribbonY}" width="${Math.max(3, s.x2 - s.x1).toFixed(1)}" height="${ribbonH}" fill="${col.solid}" rx="2"/>`;
        })
        .join("")}
    `;
  }

  const spurFocused = !isSr88 || sr88Seg === "spur";
  const passFocused = isSr88 && sr88Seg === "pass";
  const dotWxFill = isSr88 && sr88Seg === "pass" ? "var(--accent-pass)" : "var(--accent-closure)";

  const dayLabelY = wxBot + (showMicroTimeTicks ? (isMobile ? 33 : 37) : 25);

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = `
    <defs>
      <linearGradient id="r2Fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--accent-r2)" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="var(--accent-r2)" stop-opacity="0.02"/>
      </linearGradient>
    </defs>

    <!-- Option 1: Warm sunlit Daytime (6am-6pm PST) + deep Nighttime (6pm-6am PST) shading -->
    ${dayNightLayer}

    <!-- Past actual backdrop across both tiers -->
    ${
      xNow > pad.left + 4
        ? `<rect x="${pad.left}" y="${probTop}" width="${(xNow - pad.left).toFixed(1)}" height="${wxBot - probTop}" fill="var(--chart-past-tint)"/>`
        : ""
    }
    ${
      xNow - pad.left >= 48
        ? `<text x="${((pad.left + xNow) / 2).toFixed(1)}" y="15" text-anchor="middle" fill="var(--ink-muted)" font-size="${isMobile ? 9.5 : 10.5}" font-weight="600" font-family="JetBrains Mono, monospace">${pastLabel}</text>`
        : ""
    }

    <!-- Day 4-7 NWP uncertainty region across both tiers -->
    ${
      xDay3 < pad.left + plotW
        ? `<rect x="${Math.max(pad.left, xDay3).toFixed(1)}" y="${probTop}" width="${Math.max(0, pad.left + plotW - Math.max(pad.left, xDay3)).toFixed(1)}" height="${wxBot - probTop}" fill="var(--chart-nwp-tint)"/>
           <text x="${(isMobile ? pad.left + plotW - 4 : Math.min(pad.left + plotW - 4, Math.max(pad.left + 8, xDay3 + 4))).toFixed(1)}" y="15" text-anchor="${isMobile ? "end" : "start"}" fill="var(--ink-muted)" font-size="${isMobile ? 9.5 : 10.5}" font-family="JetBrains Mono, monospace">${isMobile ? "Day 4–7 (wider)" : "Day 4–7 (wider NWP uncertainty)"}</text>`
        : ""
    }

    <!-- Soft vertical wash for actual past R-2+ / closures (top tier) -->
    ${washLayer}

    <!-- Top Tier: Restriction Probability gridlines & left axis -->
    ${probTicks
      .map(
        (t) => `
        <line x1="${pad.left}" y1="${yProb(t).toFixed(1)}" x2="${pad.left + plotW}" y2="${yProb(t).toFixed(1)}" stroke="var(--chart-grid)" stroke-width="1"/>
        <text x="${pad.left - 7}" y="${(yProb(t) + 3.5).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="${isMobile ? 10 : 11}" font-family="JetBrains Mono, monospace">${Math.round(t * 100)}%</text>
      `
      )
      .join("")}

    <!-- Bottom Tier: 6h Snowfall (left) & Summit Temperature (right) header & gridlines -->
    <text x="${pad.left + 4}" y="${(wxTop - 7).toFixed(1)}" fill="var(--ink-muted)" font-size="${isMobile ? 9 : 10}" font-weight="600" font-family="JetBrains Mono, monospace">6h Snow (in)</text>
    ${
      validTempsF.length
        ? `<text x="${(pad.left + plotW - 4).toFixed(1)}" y="${(wxTop - 7).toFixed(1)}" text-anchor="end" fill="var(--accent-temp)" font-size="${isMobile ? 9 : 10}" font-weight="600" font-family="JetBrains Mono, monospace">Temp (°F)</text>`
        : ""
    }
    ${wxNormTicks
      .map((t) => {
        const y = wxTop + (1 - t) * wxH;
        const snowLabel = Math.round(t * maxSn6);
        const tempLabelF = Math.round(tempMinF + t * (tempMaxF - tempMinF));
        return `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + plotW}" y2="${y.toFixed(1)}" stroke="var(--chart-grid)" stroke-width="1"/>
        <text x="${pad.left - 7}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="${isMobile ? 9.5 : 10.5}" font-family="JetBrains Mono, monospace">${snowLabel}"</text>
        ${
          validTempsF.length
            ? `<text x="${(pad.left + plotW + 6).toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="start" fill="var(--accent-temp)" font-size="${isMobile ? 9.5 : 10.5}" font-family="JetBrains Mono, monospace">${tempLabelF}°</text>`
            : ""
        }
      `;
      })
      .join("")}

    <!-- Subtle 32°F freezing reference line in bottom weather tier -->
    ${
      showFreezeLine
        ? `<line x1="${pad.left}" y1="${yFreeze.toFixed(1)}" x2="${pad.left + plotW}" y2="${yFreeze.toFixed(1)}" stroke="var(--accent-temp)" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="3 3"/>
           <text x="${(pad.left + plotW - 4).toFixed(1)}" y="${(yFreeze - 3.5).toFixed(1)}" text-anchor="end" fill="var(--accent-temp)" fill-opacity="0.85" font-size="9" font-family="JetBrains Mono, monospace">32°F</text>`
        : ""
    }

    <!-- Shared Noon (12p PST) & Midnight (12a PST) vertical gridlines across both tiers -->
    ${noonLines
      .map(
        (d) => `
        <line x1="${d.x.toFixed(1)}" y1="${probTop}" x2="${d.x.toFixed(1)}" y2="${wxBot}" stroke="var(--chart-noon)" stroke-width="1" stroke-dasharray="3 3"/>
        ${
          showMicroTimeTicks
            ? `<text x="${d.x.toFixed(1)}" y="${(wxBot + 16).toFixed(1)}" text-anchor="middle" fill="var(--ink-muted)" font-size="9.5" font-family="JetBrains Mono, monospace">12p</text>`
            : ""
        }
        <text x="${d.x.toFixed(1)}" y="${dayLabelY.toFixed(1)}" text-anchor="middle" fill="var(--ink-secondary)" font-size="${isMobile ? 10.5 : 11}" font-family="Inter, sans-serif" font-weight="600">${escapeHtml(d.dayLabel)}</text>
      `
      )
      .join("")}

    ${midnightLines
      .map(
        (d) => `
        <line x1="${d.x.toFixed(1)}" y1="${probTop}" x2="${d.x.toFixed(1)}" y2="${(wxBot + 6).toFixed(1)}" stroke="var(--chart-midnight)" stroke-width="1.2"/>
        ${
          showMicroTimeTicks
            ? `<text x="${d.x.toFixed(1)}" y="${(wxBot + 16).toFixed(1)}" text-anchor="middle" fill="var(--ink-secondary)" font-size="9.5" font-weight="600" font-family="JetBrains Mono, monospace">12a</text>`
            : ""
        }
      `
      )
      .join("")}

    <!-- Top Tier series: Probability curves (past prior-fcst dashed vs future forecast solid) + status ribbon -->
    ${areaR2Past ? `<path d="${areaR2Past}" fill="url(#r2Fill)" fill-opacity="0.45"/>` : ""}
    ${areaR2Fut ? `<path d="${areaR2Fut}" fill="url(#r2Fill)"/>` : ""}
    ${pathR2Past ? `<path d="${pathR2Past}" fill="none" stroke="var(--accent-r2)" stroke-width="1.8" stroke-opacity="0.58" stroke-dasharray="4 3" stroke-linejoin="round"/>` : ""}
    ${pathR2Fut ? `<path d="${pathR2Fut}" fill="none" stroke="var(--accent-r2)" stroke-width="2.4" stroke-linejoin="round"/>` : ""}
    ${
      isSr88
        ? `${pathWxPast ? `<path d="${pathWxPast}" fill="none" stroke="var(--accent-closure)" stroke-width="${spurFocused ? "1.8" : "1.2"}" stroke-opacity="${spurFocused ? "0.62" : "0.24"}" stroke-dasharray="4 3" stroke-linejoin="round"/>` : ""}
           ${pathWxFut ? `<path d="${pathWxFut}" fill="none" stroke="var(--accent-closure)" stroke-width="${spurFocused ? "2.4" : "1.35"}" stroke-opacity="${spurFocused ? "1" : "0.28"}" stroke-linejoin="round"/>` : ""}
           ${pathPassPast ? `<path d="${pathPassPast}" fill="none" stroke="var(--accent-pass)" stroke-width="${passFocused ? "1.8" : "1.2"}" stroke-opacity="${passFocused ? "0.62" : "0.24"}" stroke-dasharray="3 3" stroke-linejoin="round"/>` : ""}
           ${pathPassFut ? `<path d="${pathPassFut}" fill="none" stroke="var(--accent-pass)" stroke-width="${passFocused ? "2.4" : "1.35"}" stroke-opacity="${passFocused ? "1" : "0.28"}" stroke-dasharray="5 3" stroke-linejoin="round"/>` : ""}`
        : `${pathWxPast ? `<path d="${pathWxPast}" fill="none" stroke="var(--accent-closure)" stroke-width="1.7" stroke-opacity="0.58" stroke-dasharray="4 3" stroke-linejoin="round"/>` : ""}
           ${pathWxFut ? `<path d="${pathWxFut}" fill="none" stroke="var(--accent-closure)" stroke-width="2.2" stroke-linejoin="round"/>` : ""}`
    }
    ${ribbonLayer}

    <!-- Bottom Tier series: 6-hour snow bars + summit temperature curve -->
    ${snowBars}
    ${tempPath ? `<path d="${tempPath}" fill="none" stroke="var(--accent-temp)" stroke-width="1.8" stroke-dasharray="4 3" stroke-linejoin="round"/>` : ""}

    <!-- Publish timestamp vertical marker across both tiers -->
    ${
      nowMs >= tMin && nowMs <= tMax
        ? (() => {
            const nearRight = xNow > pad.left + plotW - (isMobile ? 135 : 155);
            const tx = nearRight ? xNow - 5 : xNow + 5;
            const anchor = nearRight ? "end" : "start";
            return `<line x1="${xNow.toFixed(1)}" y1="${probTop - 5}" x2="${xNow.toFixed(1)}" y2="${(wxBot + 4).toFixed(1)}" stroke="var(--ink-primary)" stroke-width="1.5" stroke-dasharray="4 3"/>
           <text x="${tx.toFixed(1)}" y="15" text-anchor="${anchor}" fill="var(--ink-primary)" font-size="${isMobile ? 9.5 : 10.5}" font-weight="700" font-family="JetBrains Mono, monospace">${escapeHtml(formatPstMarkerTime(state.latest.generated_at_utc))}</text>`;
          })()
        : ""
    }

    <!-- Synchronized crosshair, moving bottom time tag & highlight dots across both tiers -->
    <line id="outlook-crosshair" x1="0" y1="${probTop}" x2="0" y2="${wxBot}" stroke="var(--ink-primary)" stroke-opacity="0.85" stroke-width="1.5" visibility="hidden"/>
    <circle id="outlook-dot-r2" r="4.5" fill="var(--accent-r2)" stroke="var(--chart-dot-stroke)" stroke-width="1.5" visibility="hidden"/>
    <circle id="outlook-dot-wx" r="4.5" fill="${dotWxFill}" stroke="var(--chart-dot-stroke)" stroke-width="1.5" visibility="hidden"/>
    <circle id="outlook-dot-temp" r="4.0" fill="var(--accent-temp)" stroke="var(--chart-dot-stroke)" stroke-width="1.5" visibility="hidden"/>
    <g id="outlook-tag" visibility="hidden" style="pointer-events:none;">
      <rect id="outlook-tag-rect" x="0" y="${wxBot + (isMobile ? 4 : 5)}" width="${isMobile ? 64 : 74}" height="${isMobile ? 18 : 20}" rx="2" fill="var(--control-active-bg)"/>
      <polygon id="outlook-tag-tri" points="0,0 0,0 0,0" fill="var(--control-active-bg)"/>
      <text id="outlook-tag-text" x="0" y="${wxBot + (isMobile ? 16.5 : 18.5)}" text-anchor="middle" fill="var(--control-active-ink)" font-size="${isMobile ? 9.5 : 10.5}" font-weight="700" font-family="JetBrains Mono, monospace"></text>
    </g>
    <rect id="outlook-hit" x="${pad.left}" y="${probTop}" width="${plotW}" height="${wxBot - probTop + 8}" fill="transparent" style="cursor:crosshair;"/>
  `;

  const getSnow6h = (h) => (h ? snowBlocksByStart.get(pst6hBlockStartMs(h.t))?.snowIn ?? null : null);

  // Initialize mobile readout strip with nearest hour to publish timestamp
  let defaultIdx = 0;
  let defaultDist = Infinity;
  for (let i = 0; i < times.length; i++) {
    const dist = Math.abs(times[i] - nowMs);
    if (dist < defaultDist) {
      defaultDist = dist;
      defaultIdx = i;
    }
  }
  const readoutEl = setHtml(
    "outlook-readout",
    formatOutlookReadoutHtml(activeHours[defaultIdx], isSr88, getSnow6h(activeHours[defaultIdx]), times[defaultIdx] <= nowMs, sr88Seg)
  );
  if (readoutEl) readoutEl.classList.remove("is-active");

  const hit = document.getElementById("outlook-hit");
  const crosshair = document.getElementById("outlook-crosshair");
  const tagGroup = document.getElementById("outlook-tag");
  const tagRect = document.getElementById("outlook-tag-rect");
  const tagTri = document.getElementById("outlook-tag-tri");
  const tagText = document.getElementById("outlook-tag-text");
  const tagW = isMobile ? 64 : 74;
  const tagTopY = wxBot + (isMobile ? 4 : 5);
  const dotTemp = document.getElementById("outlook-dot-temp");
  const dotR2 = document.getElementById("outlook-dot-r2");
  const dotWx = document.getElementById("outlook-dot-wx");

  const inspectClientX = (clientX, showHoverTooltip) => {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const scaleX = W / rect.width;
    const mx = (clientX - rect.left) * scaleX;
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
        `${(triCx - 4).toFixed(1)},${tagTopY} ${(triCx + 4).toFixed(1)},${tagTopY} ${triCx.toFixed(1)},${wxBot}`
      );
      tagText.setAttribute("x", (pillX + tagW / 2).toFixed(1));
      tagText.textContent = formatPstCompact(h.t);
      tagGroup.setAttribute("visibility", "visible");
    }

    if (h.tc != null && dotTemp) {
      dotTemp.setAttribute("cx", cx.toFixed(1));
      dotTemp.setAttribute("cy", yTemp((h.tc * 9) / 5 + 32).toFixed(1));
      dotTemp.setAttribute("visibility", "visible");
    } else if (dotTemp) {
      dotTemp.setAttribute("visibility", "hidden");
    }

    if (h.p_r2 != null) {
      dotR2.setAttribute("cx", cx.toFixed(1));
      dotR2.setAttribute("cy", yProb(h.p_r2).toFixed(1));
      dotR2.setAttribute("visibility", "visible");
    } else {
      dotR2.setAttribute("visibility", "hidden");
    }

    const wxVal = isSr88 ? (sr88Seg === "pass" ? h.p_pass : h.p_spur) : h.p_wx;
    if (wxVal != null) {
      dotWx.setAttribute("cx", cx.toFixed(1));
      dotWx.setAttribute("cy", yProb(wxVal).toFixed(1));
      dotWx.setAttribute("visibility", "visible");
    } else {
      dotWx.setAttribute("visibility", "hidden");
    }

    const isPast = times[bestIdx] <= nowMs;
    const sn6 = getSnow6h(h);
    const updatedReadout = setHtml("outlook-readout", formatOutlookReadoutHtml(h, isSr88, sn6, isPast, sr88Seg));
    if (updatedReadout) updatedReadout.classList.add("is-active");

    if (showHoverTooltip && tooltip) {
      const sn6Str = sn6 != null ? `${sn6.toFixed(1)}"` : "—";
      const tempF = h.tc != null ? `${Math.round((h.tc * 9) / 5 + 32)}°F` : "—";
      const gustMph = h.g_kmh != null ? `${Math.round(h.g_kmh / 1.60934)} mph` : "—";
      const tooltipBadgeColor = (b, segName = null) => {
        if (isClosedBadge(b)) return segName === "pass" ? "#f472b6" : "#f87171";
        if (b === "R-1" || b === "R-2" || b === "R-3") return "#facc15";
        if (b === "OPEN") return "#4ade80";
        return "var(--tooltip-ink)";
      };
      let actualRow = "";
      if (isSr88) {
        const spurObs = sr88HourlySegmentBadge(h, "spur");
        const passObs = sr88HourlySegmentBadge(h, "pass");
        if (spurObs || passObs) {
          actualRow = `<div style="margin-bottom:4px; padding-bottom:4px; border-bottom:1px solid var(--tooltip-divider);">
            <div class="tooltip-row" style="${sr88Seg === "spur" ? "" : "opacity:0.65;"}"><span>Actual Spur</span><strong style="color:${tooltipBadgeColor(spurObs, "spur")};">${escapeHtml(badgeMeta(spurObs).label)}</strong></div>
            <div class="tooltip-row" style="${sr88Seg === "pass" ? "" : "opacity:0.65;"}"><span>Actual Pass</span><strong style="color:${tooltipBadgeColor(passObs, "pass")};">${escapeHtml(badgeMeta(passObs).label)}</strong></div>
          </div>`;
        } else if (isPast) {
          actualRow = `<div class="tooltip-row" style="margin-bottom:4px; padding-bottom:4px; border-bottom:1px solid var(--tooltip-divider);"><span>Actual Caltrans</span><strong style="color:var(--tooltip-muted);">No obs archived</strong></div>`;
        }
      } else if (h.actual_badge) {
        actualRow = `<div class="tooltip-row" style="margin-bottom:4px; padding-bottom:4px; border-bottom:1px solid var(--tooltip-divider);"><span>Actual Caltrans</span><strong style="color:${tooltipBadgeColor(h.actual_badge)};">${escapeHtml(badgeMeta(h.actual_badge).label)}</strong></div>`;
      } else if (isPast) {
        actualRow = `<div class="tooltip-row" style="margin-bottom:4px; padding-bottom:4px; border-bottom:1px solid var(--tooltip-divider);"><span>Actual Caltrans</span><strong style="color:var(--tooltip-muted);">No obs archived</strong></div>`;
      }

      tooltip.innerHTML = `
        <div class="tooltip-time">${escapeHtml(formatPstShort(h.t))}${isPast ? " · Prior fcst" : ""}</div>
        ${actualRow}
        <div class="tooltip-row"><span>Chain Chance</span><strong>${fmtPct1(h.p_r2)}</strong></div>
        ${
          isSr88
            ? `<div class="tooltip-row" style="${sr88Seg === "spur" ? "" : "opacity:0.65;"}"><span>Carson Spur Closure</span><strong>${fmtPct1(h.p_spur)}</strong></div>
               <div class="tooltip-row" style="${sr88Seg === "pass" ? "" : "opacity:0.65;"}"><span>Carson Pass Closure</span><strong>${fmtPct1(h.p_pass)}</strong></div>`
            : `<div class="tooltip-row"><span>Closure Chance</span><strong>${fmtPct1(h.p_wx)}</strong></div>`
        }
        <div class="tooltip-row"><span>6h Snow / Temp / Gust</span><strong>${sn6Str} · ${tempF} · ${gustMph}</strong></div>
      `;

      const px = (cx / W) * rect.width;
      const placeLeft = px > rect.width * 0.65;
      tooltip.style.left = `${placeLeft ? px - 215 : px + 14}px`;
      tooltip.style.top = `14px`;
      tooltip.classList.add("visible");
    }
  };

  const onLeave = () => {
    crosshair.setAttribute("visibility", "hidden");
    if (tagGroup) tagGroup.setAttribute("visibility", "hidden");
    if (dotTemp) dotTemp.setAttribute("visibility", "hidden");
    dotR2.setAttribute("visibility", "hidden");
    dotWx.setAttribute("visibility", "hidden");
    if (tooltip) tooltip.classList.remove("visible");
    if (readoutEl) readoutEl.classList.remove("is-active");
  };

  hit.addEventListener("mousemove", (ev) => inspectClientX(ev.clientX, true));
  hit.addEventListener("click", (ev) => inspectClientX(ev.clientX, !isMobileViewport()));
  hit.addEventListener("mouseleave", onLeave);
  hit.addEventListener(
    "touchstart",
    (ev) => {
      if (ev.touches && ev.touches[0]) {
        inspectClientX(ev.touches[0].clientX, false);
      }
    },
    { passive: true }
  );
  hit.addEventListener(
    "touchmove",
    (ev) => {
      if (ev.touches && ev.touches[0]) {
        inspectClientX(ev.touches[0].clientX, false);
      }
    },
    { passive: true }
  );
}

function renderProbCell(p, cls) {
  if (p == null || Number.isNaN(p)) {
    return `<span class="prob-cell"><span class="mono" style="color:var(--ink-muted);">—</span></span>`;
  }
  const pct = Math.round(p * 100);
  return `
    <span class="prob-cell">
      <span class="mono">${pct}%</span>
      <span class="prob-bar-track"><span class="prob-bar-fill ${cls}" style="width:${pct}%"></span></span>
    </span>
  `;
}

function obsStatusChipHtml(b, route = null, segment = null) {
  if (b.period === "forecast") {
    return `<span style="color:var(--ink-muted);">—</span>`;
  }
  const isSr88 = route === "SR-88";
  const badge = isSr88 ? sr88BlockObservedBadge(b, segment || state.sr88Segment) : b.observed_status;
  if (!badge) {
    return `<span class="obs-chip obs-chip-muted" title="No Caltrans bulletin archived for this window">No obs</span>`;
  }
  let cls = "obs-chip-acc";
  if (badge === "OPEN") cls = "obs-chip-open";
  else if (badge === "R-1" || badge === "R-2" || badge === "R-3") cls = "obs-chip-r2";
  else if (isClosedBadge(badge)) {
    cls = isSr88 && (segment || state.sr88Segment) === "pass" ? "obs-chip-pass-closed" : "obs-chip-closed";
  }
  let title = badgeMeta(badge).label;
  if (isSr88 && (b.observed_spur_status || b.observed_pass_status)) {
    const sLbl = badgeMeta(b.observed_spur_status || b.observed_status).label;
    const pLbl = badgeMeta(b.observed_pass_status || b.observed_status).label;
    title = `Spur: ${sLbl} · Pass: ${pLbl}`;
  }
  return `<span class="obs-chip ${cls}" title="${escapeHtml(title)}">${escapeHtml(shortActualLabel(badge))}</span>`;
}

function getFilteredBlocks(corridor) {
  const past = corridor?.past_blocks_6h || [];
  const currAndFuture = corridor?.blocks_6h || [];
  return [...past, ...currAndFuture];
}

function renderBlocksTable(route, corridor) {
  const isSr88 = route === "SR-88";
  const seg = state.sr88Segment;
  setText("blocks-title", "14-Day Breakdown");

  const spurThCls = seg === "spur" ? "num col-focused-spur" : "num col-dimmed";
  const passThCls = seg === "pass" ? "num col-focused-pass" : "num col-dimmed";
  const spurTdCls = seg === "spur" ? "num" : "num col-dimmed";
  const passTdCls = seg === "pass" ? "num" : "num col-dimmed";
  const statusColLabel = isSr88 ? (seg === "spur" ? "Spur Status" : "Pass Status") : "Status";

  const blocks = getFilteredBlocks(corridor);
  setHtml(
    "blocks-thead",
    `
    <tr>
      <th>Day</th>
      <th>Window (PST)</th>
      <th>${statusColLabel}</th>
      <th class="num">Snow</th>
      <th class="num">Temp</th>
      <th class="num">Peak Gust</th>
      <th class="num">Chain Chance</th>
      ${isSr88 ? `<th class="${spurThCls}">Spur Closure</th><th class="${passThCls}">Pass Closure</th>` : `<th class="num">Closure Chance</th>`}
    </tr>
  `
  );

  let prevDay = null;
  setHtml(
    "blocks-tbody",
    blocks
      .map((b) => {
        const newDay = b.day_label !== prevDay;
        prevDay = b.day_label;
        const rowClasses = [];
        if (newDay) rowClasses.push("day-divider");
        if (b.period === "current") rowClasses.push("block-row-current");
        else if (b.is_today) rowClasses.push("block-row-today");
        else if (b.period === "past") rowClasses.push("block-row-past");
        const dayBadge = newDay && b.is_today ? `<span class="day-pill day-pill-today">Today</span>` : "";
        const nowBadge = b.period === "current" ? `<span class="day-pill day-pill-now">Now</span>` : "";
        return `
        <tr class="${rowClasses.join(" ")}">
          <td><strong>${newDay ? escapeHtml(b.day_label) : ""}</strong>${dayBadge}</td>
          <td class="mono">${escapeHtml(b.window_pst)}${nowBadge}</td>
          <td>${obsStatusChipHtml(b, route, seg)}</td>
          <td class="num mono">${b.snow_in > 0 ? `${Number(b.snow_in).toFixed(1)}"` : "—"}</td>
          <td class="num mono">${b.temp_f != null ? `${Number(b.temp_f)}°F` : "—"}</td>
          <td class="num mono">${b.gust_mph != null ? `${Number(b.gust_mph)} mph` : "—"}</td>
          <td class="num">${renderProbCell(b.p_r2, "r2")}</td>
          ${
            isSr88
              ? `<td class="${spurTdCls}">${renderProbCell(b.p_spur, "cls")}</td><td class="${passTdCls}">${renderProbCell(b.p_pass, "pass")}</td>`
              : `<td class="num">${renderProbCell(b.p_wx, "cls")}</td>`
          }
        </tr>
      `;
      })
      .join("")
  );
}

function renderMobileBlocksList(route, corridor) {
  const isSr88 = route === "SR-88";
  const seg = state.sr88Segment;
  const blocks = getFilteredBlocks(corridor);
  const groups = [];
  blocks.forEach((b) => {
    const last = groups[groups.length - 1];
    if (last && last.day === b.day_label) {
      last.rows.push(b);
    } else {
      groups.push({
        day: b.day_label,
        isToday: Boolean(b.is_today),
        isPastDay: b.period === "past" && !b.is_today,
        rows: [b],
      });
    }
  });

  const colHint = isSr88 ? "Chain / Spur / Pass" : "Chain / Closure";

  setHtml(
    "mobile-blocks-list",
    groups
      .map(
        (g) => `
      <div class="day-card ${g.isToday ? "day-card-today" : g.isPastDay ? "day-card-past" : ""}">
        <div class="day-card-header">
          <span>${escapeHtml(g.day)}${g.isToday ? `<span class="day-pill day-pill-today">Today</span>` : ""}</span>
          <span class="day-card-cols">${colHint}</span>
        </div>
        ${g.rows
          .map((b) => {
            const snowStr = b.snow_in > 0 ? `${Number(b.snow_in).toFixed(1)}" snow` : "Dry";
            const tempStr = b.temp_f != null ? `${Number(b.temp_f)}°F` : "—";
            const gustStr = b.gust_mph != null ? `${Number(b.gust_mph)} mph` : "—";
            const statusInline = b.period !== "forecast" ? obsStatusChipHtml(b, route, seg) : "";
            const nowInline = b.period === "current" ? `<span class="day-pill day-pill-now">Now</span>` : "";
            return `
            <div class="day-card-row ${b.period === "current" ? "day-card-row-current" : ""}">
              <div>
                <div class="day-row-time"><span>${escapeHtml(b.window_pst)}</span>${nowInline}${statusInline}</div>
                <div class="day-row-wx">${snowStr} · ${tempStr} · ${gustStr}</div>
              </div>
              <div class="day-row-pills">
                <span class="prob-pill r2">${fmtPct(b.p_r2)}</span>
                ${
                  isSr88
                    ? `<span class="prob-pill cls ${seg === "spur" ? "" : "dimmed"}">${fmtPct(b.p_spur)}</span><span class="prob-pill pass ${seg === "pass" ? "" : "dimmed"}">${fmtPct(b.p_pass)}</span>`
                    : `<span class="prob-pill cls">${fmtPct(b.p_wx)}</span>`
                }
              </div>
            </div>
          `;
          })
          .join("")}
      </div>
    `
      )
      .join("")
  );
}

function renderLiveBulletin(route, c) {
  const body = document.getElementById("live-bulletin-body");
  if (!body) return;
  const caltransUrl = CALTRANS_ROAD_URLS[route] || "https://roads.dot.ca.gov/";
  const nwsUrl = nwsForecastUrl(route);
  const ckpts = c.live_status?.checkpoints || [];
  const activeCkpts = ckpts.filter((ck) => ck.status && ck.status !== "R-0");
  const alerts = c.active_alerts || [];

  // 1. Road Alerts card (Caltrans checkpoints + CHIN bulletin)
  setText("bulletin-title", "Road Alerts");
  setText(
    "bulletin-subtitle",
    c.live_status?.observed_at_utc
      ? `Latest Caltrans report ${formatPstShort(c.live_status.observed_at_utc)}`
      : "Official Caltrans checkpoints and CHIN road report."
  );

  const expandShowLabel =
    activeCkpts.length > 0
      ? `Expand ${activeCkpts.length} active checkpoint${activeCkpts.length === 1 ? "" : "s"} & bulletin`
      : "Expand road bulletin";
  const expandHideLabel =
    activeCkpts.length > 0 ? "Collapse checkpoints & bulletin" : "Collapse road bulletin";
  setText("bulletin-expand-show", expandShowLabel);
  setText("bulletin-expand-hide", expandHideLabel);

  const bulletinCountsEl = setHtml(
    "bulletin-counts",
    `
      <a class="bulletin-head-link" href="${escapeHtml(caltransUrl)}" target="_blank" rel="noopener noreferrer" title="View official live Caltrans road conditions for ${escapeHtml(route)}">Official ${escapeHtml(route)} Status<span class="status-ext-arrow" aria-hidden="true">↗</span></a>
      <a class="bulletin-head-link" href="https://quickmap.dot.ca.gov/" target="_blank" rel="noopener noreferrer" title="Open Caltrans QuickMap">Caltrans QuickMap<span class="status-ext-arrow" aria-hidden="true">↗</span></a>
    `
  );
  bulletinCountsEl?.querySelectorAll("a.bulletin-head-link").forEach((a) => {
    a.addEventListener("click", (ev) => ev.stopPropagation());
  });

  const ckptHeaderHtml = activeCkpts.length
    ? `<div class="ckpt-header">
         <span class="ckpt-sub">Active Caltrans Checkpoints (${activeCkpts.length})</span>
       </div>`
    : "";

  const ckptHtml = activeCkpts.length
    ? activeCkpts
        .map((ck) => {
          const bm = badgeMeta(ck.status === "R-0" ? "OPEN" : ck.status.includes("CLOSED") ? "CLOSED" : ck.status);
          return `
            <div class="ckpt-row">
              <div>
                <div class="ckpt-loc">${escapeHtml(ck.location)} (${escapeHtml(ck.direction)})</div>
                <div class="ckpt-sub">${ck.elevation_ft ? `${Number(ck.elevation_ft).toLocaleString()} ft · ` : ""}${escapeHtml(ck.status_ts_local || "")}</div>
              </div>
              <a class="status-badge ${bm.cls}" href="${caltransUrl}" target="_blank" rel="noopener noreferrer" title="View live Caltrans status for ${route}">
                ${escapeHtml(ck.status)}<span class="status-ext-arrow" aria-hidden="true">↗</span>
              </a>
            </div>
          `;
        })
        .join("")
    : `<div class="ckpt-sub">No active passenger checkpoints currently reported.</div>`;

  body.innerHTML = `
    <div>
      ${ckptHeaderHtml}
      <div class="ckpt-list">${ckptHtml}</div>
    </div>
    <div>
      <div class="bulletin-links">
        <span class="ckpt-sub">Latest Caltrans CHIN Bulletin (${escapeHtml(formatPstShort(c.live_status?.observed_at_utc))})</span>
      </div>
      <pre class="chin-pre">${escapeHtml(c.live_status?.chin_text || "No CHIN bulletin archived yet.")}</pre>
    </div>
  `;

  // 2. Weather Alerts card (active NWS watches, warnings, advisories)
  const wxBody = document.getElementById("weather-alerts-body");
  if (wxBody) {
    setText("weather-alerts-title", "Weather Alerts");
    setText(
      "weather-alerts-subtitle",
      alerts.length > 0
        ? "Official NWS watches, warnings, and advisories."
        : "No active NWS watches, warnings, or advisories."
    );
    setText(
      "weather-alerts-expand-show",
      alerts.length > 0
        ? `Expand ${alerts.length} active weather alert${alerts.length === 1 ? "" : "s"}`
        : "Expand weather alerts"
    );
    setText("weather-alerts-expand-hide", "Collapse weather alerts");

    const wxCountsEl = setHtml(
      "weather-alerts-counts",
      `
        <a class="bulletin-head-link" href="${escapeHtml(nwsUrl)}" target="_blank" rel="noopener noreferrer" title="View official NWS 7-day point forecast for ${escapeHtml(route)} ${escapeHtml(c.pass_name)}">NWS Forecast<span class="status-ext-arrow" aria-hidden="true">↗</span></a>
        ${alerts.length === 0 ? `<span class="bulletin-count-chip">No active alerts</span>` : ""}
      `
    );
    wxCountsEl?.querySelectorAll("a.bulletin-head-link").forEach((a) => {
      a.addEventListener("click", (ev) => ev.stopPropagation());
    });

    const alertPillsHtml = alerts
      .map((a) => {
        const isAdv = /advisory|watch/i.test(a.event);
        const href = nwsAlertUrl(route, a);
        return `<a class="alert-tag ${isAdv ? "advisory" : ""}" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(a.headline || a.event)}">${escapeHtml(a.event)}<span class="status-ext-arrow" aria-hidden="true">↗</span></a>`;
      })
      .join("");
    const wxPillsEl = setHtml("weather-alerts-pills", alertPillsHtml);
    wxPillsEl?.querySelectorAll("a.alert-tag").forEach((a) => {
      a.addEventListener("click", (ev) => ev.stopPropagation());
    });

    wxBody.innerHTML = alerts.length
      ? `<div class="ckpt-list">
           ${alerts
             .map((a) => {
               const href = nwsAlertUrl(route, a);
               return `<a class="ckpt-row" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" title="View official NWS ${escapeHtml(a.event)} details" style="background:var(--alert-bg); border:1px solid var(--alert-border);">
                 <div>
                   <div class="ckpt-loc" style="color:var(--ink-primary);">${escapeHtml(a.event)} <span class="status-ext-arrow" aria-hidden="true">↗</span></div>
                   <div class="ckpt-sub" style="color:var(--ink-secondary);">${escapeHtml(a.headline || "")}</div>
                 </div>
               </a>`;
             })
             .join("")}
         </div>`
      : `<div class="ckpt-sub">No active NWS watches, warnings, or advisories currently in effect.</div>`;
  }
}

function formatDelayMin(minutes) {
  if (minutes == null || isNaN(minutes)) return "—";
  const m = Math.round(minutes);
  if (m < 60) return `${m}m`;
  const hrs = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${hrs}h ${remM}m` : `${hrs}h`;
}

function formatDelayRange(q1, q3) {
  if (q1 == null || q3 == null) return "—";
  return `${formatDelayMin(q1)} – ${formatDelayMin(q3)}`;
}

function renderHistoricalDelays(route, c) {
  const body = document.getElementById("historical-delay-body");
  if (!body) return;

  const hd = c?.historical_delays;
  if (!hd) {
    body.innerHTML = `<div class="ckpt-sub">No historical delay records available for ${escapeHtml(route)}.</div>`;
    return;
  }

  const passName = c.pass_name || hd.name || route;
  const isAvy = !!hd.avalanche_control?.applicable;
  const avyStats = hd.avalanche_control?.stats;
  const overallStats = hd.overall;
  const focusStats = isAvy && avyStats ? avyStats : overallStats;

  setText("historical-delay-title", `${route} Historical Opening Delay`);
  setText(
    "historical-delay-subtitle",
    `Reopening durations from 16 winters of Caltrans pass logs (2010–2027, ${Number(hd.total_recorded_events || 0).toLocaleString()} events analyzed).`
  );

  const badgeHtml = isAvy && avyStats
    ? `<span class="badge-delay-highlight">Avy Control: ${formatDelayMin(avyStats.median_min)} median · ${avyStats.pct_under_2h}% &lt;2h</span>`
    : `<span class="badge-delay-highlight">All Closures: ${formatDelayMin(overallStats.median_min)} median · ${overallStats.pct_under_2h}% &lt;2h</span>`;
  setHtml("historical-delay-badge", badgeHtml);

  setText("historical-delay-expand-show", `Expand historical opening delay (${hd.total_recorded_events} events)`);
  setText("historical-delay-expand-hide", "Collapse historical opening delay");

  // Hero Card HTML
  let heroHtml = "";
  if (isAvy && avyStats) {
    const holdStats = hd.avalanche_control.hold_stats;
    const closureStats = hd.avalanche_control.closure_stats;
    const holdsBreakdown = holdStats && closureStats
      ? `<div class="delay-hero-subnotes">
           <span><strong>Traffic Holds:</strong> median ${formatDelayMin(holdStats.median_min)} (${holdStats.pct_under_2h}% &lt;2h, n=${holdStats.count})</span>
           <span><strong>Gate Closures:</strong> median ${formatDelayMin(closureStats.median_min)} (${closureStats.pct_under_2h}% &lt;2h, n=${closureStats.count})</span>
         </div>`
      : "";

    heroHtml = `
      <div class="delay-hero-card">
        <div class="delay-hero-header">
          <div class="delay-hero-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            </svg>
            Avalanche Control Reopening Delay — ${escapeHtml(passName)}
          </div>
          <div class="delay-hero-badge">${avyStats.count} Recorded Operations (2010–2027)</div>
        </div>
        <div class="delay-hero-desc">
          Caltrans performs controlled avalanche blasting and rotary snowblower clearing across ${escapeHtml(passName)}.
          Typical avalanche control closures reopen in <strong>${formatDelayRange(avyStats.q1_min, avyStats.q3_min)}</strong> (median <strong>${formatDelayMin(avyStats.median_min)}</strong>).
          <strong>${avyStats.pct_under_2h}%</strong> of all avalanche stoppages reopen in under 2 hours, and <strong>${avyStats.pct_under_1h}%</strong> clear in 1 hour or less.
        </div>
        ${holdsBreakdown}
      </div>
    `;
  } else {
    heroHtml = `
      <div class="delay-hero-card">
        <div class="delay-hero-header">
          <div class="delay-hero-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            No Avalanche Control on ${escapeHtml(route)} — Traffic &amp; Snow Removal Delays
          </div>
          <div class="delay-hero-badge">${overallStats.count} Closures Analyzed</div>
        </div>
        <div class="delay-hero-desc">
          Caltrans does not conduct avalanche control on I-80 Donner Summit because no active avalanche chutes cross the interstate.
          Closures on I-80 are driven by <strong>traffic collisions</strong>, <strong>multiple spinouts</strong>, and <strong>heavy snow removal</strong>.
          Typical closures reopen in <strong>${formatDelayRange(overallStats.q1_min, overallStats.q3_min)}</strong> (median <strong>${formatDelayMin(overallStats.median_min)}</strong>), with <strong>${overallStats.pct_under_2h}%</strong> reopening within 2 hours.
        </div>
      </div>
    `;
  }

  // KPI Strip
  const primaryLabel = isAvy ? "Avy Control Median" : "All Closures Median";
  const primaryVal = formatDelayMin(focusStats.median_min);
  const primaryNote = `Mean: ${formatDelayMin(focusStats.mean_min)} · n=${focusStats.count}`;
  const iqrVal = formatDelayRange(focusStats.q1_min, focusStats.q3_min);
  const p90Val = formatDelayMin(focusStats.p90_min);

  const kpisHtml = `
    <div class="kpi-strip">
      <div class="kpi-box">
        <div class="kpi-label">${escapeHtml(primaryLabel)}</div>
        <div class="kpi-value">${escapeHtml(primaryVal)}</div>
        <div class="kpi-note">${escapeHtml(primaryNote)}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Typical Range (IQR)</div>
        <div class="kpi-value">${escapeHtml(iqrVal)}</div>
        <div class="kpi-note">Middle 50% of historical events</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Reopened ≤ 1 Hour</div>
        <div class="kpi-value">${focusStats.pct_under_1h}%</div>
        <div class="kpi-note">${Math.round(focusStats.count * focusStats.pct_under_1h / 100)} of ${focusStats.count} events</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Reopened ≤ 2 Hours</div>
        <div class="kpi-value">${focusStats.pct_under_2h}%</div>
        <div class="kpi-note">90th percentile: ${escapeHtml(p90Val)}</div>
      </div>
    </div>
  `;

  // Duration Distribution Rows
  const buckets = focusStats.buckets || [];
  const maxBucketPct = Math.max(...buckets.map((b) => b.pct), 1);
  const distRowsHtml = buckets
    .map((b) => {
      const fillW = Math.round((b.pct / maxBucketPct) * 100);
      return `
        <div class="delay-meter-row">
          <div class="delay-meter-label">${escapeHtml(b.label)}</div>
          <div class="delay-meter-track" title="${b.count} events (${b.pct}%)">
            <div class="delay-meter-fill" style="width:${fillW}%"></div>
          </div>
          <div class="delay-meter-val"><strong>${b.pct}%</strong> (${b.count})</div>
        </div>
      `;
    })
    .join("");

  // Segment breakdown
  const segs = hd.by_segment || [];
  const segsHtml = segs.length
    ? `<div class="delay-seg-list">
         ${segs
           .map(
             (s) => `
           <div class="delay-seg-row">
             <span class="delay-seg-name">${escapeHtml(s.segment)}</span>
             <span class="delay-seg-stat">Median: <strong>${formatDelayMin(s.median_min)}</strong> (${s.pct_under_2h}% &lt;2h, n=${s.count})</span>
           </div>
         `
           )
           .join("")}
       </div>`
    : `<div class="ckpt-sub">No segment breakdown available.</div>`;

  // Takeaways
  let takeawaysHtml = "";
  if (route === "US-50") {
    takeawaysHtml = `
      <ul class="delay-takeaway-list">
        <li><strong>Routine blaster holds:</strong> Over half (60%) reopen in under 1 hour. Traffic is held at Kyburz / Twin Bridges while crews shoot and plows clear the road.</li>
        <li><strong>Evening avalanche control:</strong> Work between 16:00 and 22:00 PST averages 38 minutes median, as plows follow immediately behind blaster teams.</li>
        <li><strong>Rare extended closures (&gt;4 hrs):</strong> Represent less than 3% of events, occurring only when massive slides spill across all lanes or blizzard whiteouts halt equipment.</li>
      </ul>
    `;
  } else if (route === "SR-88") {
    takeawaysHtml = `
      <ul class="delay-takeaway-list">
        <li><strong>Carson Spur avalanche control:</strong> Typical holds last 1 to 2.5 hours (median 72 min). 69% reopen within 2 hours.</li>
        <li><strong>Carson Pass operations:</strong> Higher elevations and steeper chutes average 65 min median, with 53% clearing in under 2 hours.</li>
        <li><strong>Snow &amp; blizzard closures:</strong> Unlike brief avalanche holds, winter snow closures on SR-88 can be extended (median 9.1 hours) during intense Sierra storms.</li>
      </ul>
    `;
  } else {
    takeawaysHtml = `
      <ul class="delay-takeaway-list">
        <li><strong>No avalanche closures:</strong> Donner Summit has no active avalanche paths threatening the highway; closures are 100% traffic, spinout, or plowing related.</li>
        <li><strong>Spinout clear-outs:</strong> Median 45 minutes. Caltrans and CHP hold traffic at Kingvale, Baxter, or Truckee while tow trucks untangle stuck vehicles.</li>
        <li><strong>Snow clearing &amp; plowing:</strong> Median 60 minutes. Brief holds allow tandem plows and rotary blowers to clear lanes without stuck passenger traffic.</li>
      </ul>
    `;
  }

  // Reason Breakdown Table Rows
  const reasons = hd.by_reason || [];
  const reasonRowsHtml = reasons
    .map(
      (r) => `
      <tr>
        <td style="font-weight:600; color:var(--ink-primary);">${escapeHtml(r.category)}</td>
        <td class="num">${r.count}</td>
        <td class="num font-mono"><strong>${formatDelayMin(r.median_min)}</strong></td>
        <td class="num font-mono">${formatDelayRange(r.q1_min, r.q3_min)}</td>
        <td class="num font-mono">${r.pct_under_2h}%</td>
      </tr>
    `
    )
    .join("");

  body.innerHTML = `
    <div class="delay-container">
      ${heroHtml}
      ${kpisHtml}

      <div class="delay-subgrid">
        <div class="delay-card">
          <div class="delay-card-title">${isAvy ? "Avalanche Control" : "Highway Closure"} Duration Distribution (${focusStats.count} events)</div>
          <div class="delay-meter-list">
            ${distRowsHtml}
          </div>
        </div>

        <div class="delay-card">
          <div class="delay-card-title">Key Operational Rules of Thumb</div>
          ${takeawaysHtml}
          <div class="delay-card-title" style="margin-top:8px;">Delays by Highway Segment &amp; Gate</div>
          ${segsHtml}
        </div>
      </div>

      <div class="delay-card">
        <div class="delay-card-title">Historical Delays by Closure Cause (${hd.total_recorded_events} total events)</div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Closure Cause</th>
                <th class="num">Events</th>
                <th class="num">Median Reopen</th>
                <th class="num">Typical Range (IQR)</th>
                <th class="num">Reopened ≤ 2h</th>
              </tr>
            </thead>
            <tbody>
              ${reasonRowsHtml}
            </tbody>
          </table>
        </div>
      </div>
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

  const isSr88 = route === "SR-88";
  const seg = state.sr88Segment;
  syncSr88SegmentPickers();

  // Keep closure target button label aligned with active SR-88 segment
  const wxTargetBtn = document.querySelector('#replay-target-picker .seg-btn[data-target="wx"]');
  if (wxTargetBtn) {
    wxTargetBtn.textContent = isSr88 ? (seg === "pass" ? "Pass Closure" : "Spur Closure") : "Closure";
  }

  const overallR2 = vc.live_scorecard?.overall?.r2 || { hours: 0 };
  const lowoR2 = vc.historical_lowo_benchmark?.y_r2 || {};
  const lowoWxKey = isSr88 ? (seg === "pass" ? "y_pass_closed" : "y_spur_closed") : "y_wx_closed";
  const lowoWx = vc.historical_lowo_benchmark?.[lowoWxKey] || {};
  const lowoWxLabel = isSr88 ? (seg === "pass" ? "Pass Closure" : "Spur Closure") : "Closure";

  const snaps = Number(vc.snapshots_archived) || 0;
  const verifHours = Number(overallR2.hours) || 0;

  // Early accumulation transparency banner
  const banner = document.getElementById("verif-early-banner");
  if (banner) {
    if (verifHours < 48) {
      banner.hidden = false;
      banner.innerHTML = `
        <strong>Live tracking active (${snaps} forecast snapshot${snaps === 1 ? "" : "s"}, ${verifHours} verified hour${verifHours === 1 ? "" : "s"} on ${route}):</strong>
        Going-forward verification updates automatically every 2 hours as Caltrans reports arrive.
        Full lead-time ROC-AUC &amp; Brier Skill Score unlock once both open and chain-control hours accumulate; the 15-winter out-of-sample benchmark is shown alongside for reference.
      `;
    } else {
      banner.hidden = true;
    }
  }

  // KPIs
  setHtml(
    "verif-kpis",
    `
    <div class="kpi-box">
      <div class="kpi-label">Forecast Snapshots</div>
      <div class="kpi-value">${snaps}</div>
      <div class="kpi-note">Logged on each NWS refresh (${escapeHtml(v.model_version)})</div>
    </div>
    <div class="kpi-box">
      <div class="kpi-label">Verified Hours (${route})</div>
      <div class="kpi-value">${verifHours}</div>
      <div class="kpi-note">Matched against live Caltrans CHIN</div>
    </div>
    <div class="kpi-box">
      <div class="kpi-label">Live Chain Brier Score</div>
      <div class="kpi-value">${overallR2.brier != null ? fmtNum(overallR2.brier, 4) : "—"}</div>
      <div class="kpi-note">15-winter LOWO ref: ${lowoR2.brier != null ? fmtNum(lowoR2.brier, 4) : "—"} (lower is better)</div>
    </div>
    <div class="kpi-box">
      <div class="kpi-label">15-Winter LOWO ROC-AUC</div>
      <div class="kpi-value">${lowoR2.roc_auc != null ? fmtNum(lowoR2.roc_auc, 3) : "—"}</div>
      <div class="kpi-note">Chain BSS ${lowoR2.bss != null ? `+${Number(lowoR2.bss).toFixed(2)}` : "—"} · ${lowoWxLabel} ROC ${lowoWx.roc_auc != null ? fmtNum(lowoWx.roc_auc, 3) : "—"}</div>
    </div>
  `
  );

  renderReplayChart(route, vc);
  renderLeadScoreTable(vc);
  renderCalibrationChart(route, lowoR2, lowoWx, lowoWxLabel);
}

function replayRowBadge(row, route, seg) {
  if (!row) return null;
  if (route !== "SR-88") return row.badge;
  const segClosed = seg === "pass" ? row.pass === 1 : row.spur === 1;
  if (segClosed) {
    if (seg === "pass" && row.badge === "AVY_CLOSED" && row.spur === 1) return "WX_CLOSED";
    return isClosedBadge(row.badge) ? row.badge : "WX_CLOSED";
  }
  if (isClosedBadge(row.badge)) {
    return row.r2 ? "R-2" : "OPEN";
  }
  return row.badge;
}

function replayRowPred(row, target, lead, route, seg) {
  const pObj = row?.preds?.[lead];
  if (!pObj) return null;
  if (target === "r2") return pObj.p_r2;
  if (route === "SR-88") {
    return seg === "pass" ? pObj.p_pass : pObj.p_spur;
  }
  return pObj.p_wx;
}

function formatReplayReadoutHtml(row, target, lead, route = "I-80", seg = "spur") {
  if (!row) {
    return `
      <div class="readout-row"><span class="readout-item">Tap or drag replay chart to inspect hours</span></div>
      <div class="readout-row"><span class="readout-item readout-muted">—</span></div>
    `;
  }
  const isSr88 = route === "SR-88";
  const pVal = replayRowPred(row, target, lead, route, seg);
  const effBadge = replayRowBadge(row, route, seg);
  const col = actualStatusColor(effBadge, isSr88 ? seg : null)?.solid || "var(--ink-primary)";
  const lineCol =
    target === "r2"
      ? "var(--accent-r2)"
      : isSr88 && seg === "pass"
        ? "var(--accent-pass)"
        : "var(--accent-closure)";
  const actualPrefix = isSr88 ? (seg === "pass" ? "Pass " : "Spur ") : "Actual ";
  return `
    <div class="readout-row">
      <span class="readout-item"><span class="readout-time-badge">${escapeHtml(formatPstCompact(row.t))} PST</span></span>
      <span class="readout-item">${actualPrefix}<strong style="color:${col}">${escapeHtml(shortActualLabel(effBadge))}</strong></span>
    </div>
    <div class="readout-row">
      <span class="readout-item">Pred (${escapeHtml(lead)}): <strong style="color:${lineCol}">${pVal != null ? fmtPct1(pVal) : "No snapshot"}</strong></span>
    </div>
  `;
}

function renderReplayChart(route, vc) {
  const svg = document.getElementById("replay-chart");
  const tooltip = document.getElementById("replay-tooltip");
  if (!svg) return;
  const series = vc.replay_hourly || [];
  const target = state.replayTarget;
  const lead = state.replayLead;
  const isSr88 = route === "SR-88";
  const seg = state.sr88Segment;
  const segName = seg === "pass" ? "Carson Pass" : "Carson Spur";

  const targetTitle =
    target === "r2"
      ? "Chains Probability"
      : isSr88
        ? `${segName} Closure`
        : "Closure Probability";
  const lineColor =
    target === "r2"
      ? "var(--accent-r2)"
      : isSr88 && seg === "pass"
        ? "var(--accent-pass)"
        : "var(--accent-closure)";
  const clsSwatch = isSr88 && seg === "pass" ? "var(--accent-pass-soft)" : "var(--accent-closure-soft)";
  const clsLegendLabel = isSr88 ? `Actual ${segName} Closure` : "Actual Closure";

  setText("replay-title", `${route} ${vc.pass_name} — ${targetTitle} (${lead} lead)`);

  setHtml(
    "replay-legend",
    `
    <span class="legend-item"><span class="legend-swatch" style="background:${lineColor}"></span>Predicted (${escapeHtml(lead)})</span>
    <span class="legend-item"><span class="legend-swatch band" style="background:var(--accent-r2-soft)"></span>Actual Chain</span>
    <span class="legend-item"><span class="legend-swatch band" style="background:${clsSwatch}"></span>${clsLegendLabel}</span>
    <span class="legend-item"><span class="legend-swatch band" style="background:var(--accent-accident-soft)"></span>Accident (excluded)</span>
  `
  );

  const isMobile = isMobileViewport();
  const W = isMobile ? 420 : 960;
  const H = isMobile ? 240 : 284;
  const pad = isMobile
    ? { top: 24, right: 12, bottom: 34, left: 38 }
    : { top: 28, right: 20, bottom: 38, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  if (!series.length) {
    svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--ink-muted)" font-size="13">Waiting for verified road observations to accumulate…</text>`;
    setHtml("replay-readout", `<span>Waiting for verified road observations…</span>`);
    return;
  }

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
      const isClosed = isSr88 ? (seg === "pass" ? r.pass === 1 : r.spur === 1) : Boolean(r.wx);
      if (isClosed) fill = isSr88 && seg === "pass" ? "var(--chart-wash-pass)" : "var(--chart-wash-closed)";
      else if (r.acc) fill = "var(--chart-wash-acc)";
      else if (r.r2) fill = "var(--chart-wash-r2)";
      if (!fill) return "";
      return `<rect x="${xOf(times[i]).toFixed(1)}" y="${pad.top}" width="${(hrW + 0.5).toFixed(1)}" height="${plotH}" fill="${fill}"/>`;
    })
    .join("");

  const pts = [];
  series.forEach((r, i) => {
    const pVal = replayRowPred(r, target, lead, route, seg);
    if (pVal == null) return;
    pts.push({ idx: i, x: xOf(times[i]) + hrW / 2, y: yOf(pVal), p: pVal, r });
  });

  const linePath = pts.map((pt, k) => `${k === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ");
  const dotsHtml =
    pts.length <= 72
      ? pts
          .map(
            (pt) =>
              `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="4" fill="${lineColor}" stroke="var(--chart-dot-stroke)" stroke-width="1.5"/>`
          )
          .join("")
      : "";

  const yTicks = [0, 0.25, 0.5, 0.75, 1.0];
  const tickCount = isMobile ? 4 : 6;
  const xTicks = Array.from({ length: tickCount }, (_, i) => {
    const t = tMin + (i / (tickCount - 1)) * (tMax - tMin);
    const anchor = i === 0 ? "start" : i === tickCount - 1 ? "end" : "middle";
    return {
      x: xOf(t),
      anchor,
      label: isMobile
        ? formatPstCompact(new Date(t).toISOString())
        : formatPstAxis(new Date(t).toISOString(), tMax - tMin <= 48 * 3600_000),
    };
  });

  // Midnight (solid) and noon (dashed) PST vertical reference lines across replay range
  const replayMidnights = [];
  const replayNoons = [];
  for (let t = Math.ceil(tMin / 3600_000) * 3600_000; t <= tMax; t += 3600_000) {
    const hr = getPstHour(new Date(t).toISOString());
    if (hr === 0) replayMidnights.push(xOf(t));
    else if (hr === 12) replayNoons.push(xOf(t));
  }

  svg.innerHTML = `
    ${yTicks
      .map(
        (t) => `
        <line x1="${pad.left}" y1="${yOf(t).toFixed(1)}" x2="${pad.left + plotW}" y2="${yOf(t).toFixed(1)}" stroke="var(--chart-grid)"/>
        <text x="${pad.left - 7}" y="${(yOf(t) + 3.5).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="${isMobile ? 10 : 11}" font-family="JetBrains Mono, monospace">${Math.round(t * 100)}%</text>
      `
      )
      .join("")}
    ${replayNoons
      .map((x) => `<line x1="${x.toFixed(1)}" y1="${pad.top}" x2="${x.toFixed(1)}" y2="${pad.top + plotH}" stroke="var(--chart-noon)" stroke-width="1" stroke-dasharray="3 3"/>`)
      .join("")}
    ${replayMidnights
      .map((x) => `<line x1="${x.toFixed(1)}" y1="${pad.top}" x2="${x.toFixed(1)}" y2="${pad.top + plotH}" stroke="var(--chart-midnight)" stroke-width="1.25"/>`)
      .join("")}
    ${xTicks
      .map(
        (d) => `<text x="${d.x.toFixed(1)}" y="${H - 11}" text-anchor="${d.anchor}" fill="var(--ink-secondary)" font-size="${isMobile ? 9.5 : 10.5}" font-family="Inter, sans-serif">${escapeHtml(d.label)}</text>`
      )
      .join("")}
    ${bands}
    ${pts.length >= 2 ? `<path d="${linePath}" fill="none" stroke="${lineColor}" stroke-width="2.5" stroke-linejoin="round"/>` : ""}
    ${dotsHtml}
    ${
      !pts.length
        ? `<text x="${pad.left + plotW / 2}" y="${pad.top + plotH / 2}" text-anchor="middle" fill="var(--ink-muted)" font-size="${isMobile ? 11 : 13}">No matured ${escapeHtml(lead)} lead predictions yet — try 0–24h.</text>`
        : ""
    }
    <line id="replay-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" stroke="var(--ink-primary)" stroke-opacity="0.85" stroke-width="1.5" visibility="hidden"/>
    <g id="replay-tag" visibility="hidden" style="pointer-events:none;">
      <rect id="replay-tag-rect" x="0" y="${pad.top + plotH + (isMobile ? 4 : 5)}" width="${isMobile ? 64 : 74}" height="${isMobile ? 18 : 20}" rx="2" fill="var(--control-active-bg)"/>
      <polygon id="replay-tag-tri" points="0,0 0,0 0,0" fill="var(--control-active-bg)"/>
      <text id="replay-tag-text" x="0" y="${pad.top + plotH + (isMobile ? 16.5 : 18.5)}" text-anchor="middle" fill="var(--control-active-ink)" font-size="${isMobile ? 9.5 : 10.5}" font-weight="700" font-family="JetBrains Mono, monospace"></text>
    </g>
    <rect id="replay-hit" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>
  `;

  const replayReadoutEl = setHtml("replay-readout", formatReplayReadoutHtml(series[series.length - 1], target, lead, route, seg));
  if (replayReadoutEl) replayReadoutEl.classList.remove("is-active");

  const hit = document.getElementById("replay-hit");
  const crosshair = document.getElementById("replay-crosshair");
  const tagGroup = document.getElementById("replay-tag");
  const tagRect = document.getElementById("replay-tag-rect");
  const tagTri = document.getElementById("replay-tag-tri");
  const tagText = document.getElementById("replay-tag-text");
  const tagW = isMobile ? 64 : 74;
  const plotBot = pad.top + plotH;
  const tagTopY = plotBot + (isMobile ? 4 : 5);

  const inspectClientX = (clientX, showHoverTooltip) => {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const mx = ((clientX - rect.left) * W) / rect.width;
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
      if (tooltip) tooltip.classList.remove("visible");
      if (crosshair) crosshair.setAttribute("visibility", "hidden");
      if (tagGroup) tagGroup.setAttribute("visibility", "hidden");
      if (replayReadoutEl) replayReadoutEl.classList.remove("is-active");
      return;
    }

    const cx = xOf(new Date(best.t).getTime()) + hrW / 2;
    if (crosshair) {
      crosshair.setAttribute("x1", cx.toFixed(1));
      crosshair.setAttribute("x2", cx.toFixed(1));
      crosshair.setAttribute("visibility", "visible");
    }
    if (tagGroup && tagRect && tagTri && tagText) {
      const pillX = Math.max(pad.left, Math.min(pad.left + plotW - tagW, cx - tagW / 2));
      const triCx = Math.max(pillX + 5, Math.min(pillX + tagW - 5, cx));
      tagRect.setAttribute("x", pillX.toFixed(1));
      tagTri.setAttribute(
        "points",
        `${(triCx - 4).toFixed(1)},${tagTopY} ${(triCx + 4).toFixed(1)},${tagTopY} ${triCx.toFixed(1)},${plotBot}`
      );
      tagText.setAttribute("x", (pillX + tagW / 2).toFixed(1));
      tagText.textContent = formatPstCompact(best.t);
      tagGroup.setAttribute("visibility", "visible");
    }

    const updatedReadout = setHtml("replay-readout", formatReplayReadoutHtml(best, target, lead, route, seg));
    if (updatedReadout) updatedReadout.classList.add("is-active");

    if (showHoverTooltip && tooltip) {
      const pVal = replayRowPred(best, target, lead, route, seg);
      const effBadge = replayRowBadge(best, route, seg);
      tooltip.innerHTML = `
        <div class="tooltip-time">${escapeHtml(formatPstShort(best.t))}</div>
        <div class="tooltip-row"><span>${isSr88 ? `Actual ${segName}` : "Actual Status"}</span><strong>${escapeHtml(badgeMeta(effBadge).label)}</strong></div>
        <div class="tooltip-row"><span>Predicted (${escapeHtml(lead)})</span><strong>${pVal != null ? fmtPct1(pVal) : "No snapshot"}</strong></div>
      `;
      const px = (cx / W) * rect.width;
      tooltip.style.left = `${px > rect.width * 0.65 ? px - 210 : px + 14}px`;
      tooltip.style.top = `14px`;
      tooltip.classList.add("visible");
    }
  };

  hit.addEventListener("mousemove", (ev) => inspectClientX(ev.clientX, true));
  hit.addEventListener("click", (ev) => inspectClientX(ev.clientX, !isMobileViewport()));
  hit.addEventListener("mouseleave", () => {
    if (tooltip) tooltip.classList.remove("visible");
    if (crosshair) crosshair.setAttribute("visibility", "hidden");
    if (tagGroup) tagGroup.setAttribute("visibility", "hidden");
    if (replayReadoutEl) replayReadoutEl.classList.remove("is-active");
  });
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

function renderLeadScoreTable(vc) {
  const byLead = vc.live_scorecard?.by_lead || {};
  const overall = vc.live_scorecard?.overall?.r2 || { hours: 0 };
  const rows = [
    ...(state.verification.lead_buckets || []).map((b) => ({ label: b, m: byLead[b]?.r2 || { hours: 0 } })),
    { label: "All Leads", m: overall, bold: true },
  ];

  setHtml(
    "lead-score-tbody",
    rows
      .map(
        ({ label, m, bold }) => `
      <tr ${bold ? 'class="day-divider"' : ""}>
        <td>${bold ? `<strong>${escapeHtml(label)}</strong>` : escapeHtml(label)}</td>
        <td class="num mono">${Number(m.hours) || 0}</td>
        <td class="num mono">${m.hours ? fmtPct1(m.base_rate) : "—"}</td>
        <td class="num mono">${m.hours ? fmtPct1(m.mean_pred) : "—"}</td>
        <td class="num mono">${m.brier != null ? fmtNum(m.brier, 4) : "—"}</td>
        <td class="num mono">${m.roc_auc != null ? fmtNum(m.roc_auc, 3) : "—"}</td>
      </tr>
    `
      )
      .join("")
  );
}

function renderCalibrationChart(route, lowoR2, lowoWx, lowoWxLabel = "Closure") {
  const svg = document.getElementById("calibration-chart");
  if (!svg) return;
  const cal = lowoR2.calibration || [];
  setText(
    "cal-subtitle",
    `${route} Chain reliability across ${lowoR2.n_winters || 15} held-out winters (${(lowoR2.n_hours || 0).toLocaleString()} hrs).`
  );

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
        <line x1="${pad.left}" y1="${yOf(t).toFixed(1)}" x2="${pad.left + plotW}" y2="${yOf(t).toFixed(1)}" stroke="var(--chart-grid)"/>
        <line x1="${xOf(t).toFixed(1)}" y1="${pad.top}" x2="${xOf(t).toFixed(1)}" y2="${pad.top + plotH}" stroke="var(--chart-grid)" stroke-opacity="0.7"/>
        <text x="${pad.left - 8}" y="${(yOf(t) + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="10.5" font-family="JetBrains Mono, monospace">${Math.round(t * 100)}%</text>
        <text x="${xOf(t).toFixed(1)}" y="${H - 18}" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5" font-family="JetBrains Mono, monospace">${Math.round(t * 100)}%</text>
      `
      )
      .join("")}
    <text x="${pad.left + plotW / 2}" y="${H - 3}" text-anchor="middle" fill="var(--ink-muted)" font-size="10.5">Predicted Probability</text>
    <line x1="${xOf(0)}" y1="${yOf(0)}" x2="${xOf(1)}" y2="${yOf(1)}" stroke="var(--chart-diagonal)" stroke-dasharray="4 4" stroke-width="1.4"/>
    ${cal.length >= 2 ? `<path d="${path}" fill="none" stroke="var(--accent-r2)" stroke-width="2.4"/>` : ""}
    ${cal
      .map(
        (b) => `
        <circle cx="${xOf(b.mean_pred).toFixed(1)}" cy="${yOf(b.obs_rate).toFixed(1)}" r="4.8" fill="var(--accent-r2)" stroke="var(--chart-dot-stroke)" stroke-width="1.6">
          <title>${escapeHtml(b.label)}: predicted ${fmtPct1(b.mean_pred)}, observed ${fmtPct1(b.obs_rate)} (${Number(b.hours || 0).toLocaleString()} hrs)</title>
        </circle>
      `
      )
      .join("")}
  `;

  setHtml(
    "lowo-summary-strip",
    `
    <strong>${route} 15-Winter Benchmark:</strong>
    Chain ROC-AUC <span class="mono">${fmtNum(lowoR2.roc_auc, 3)}</span> · PR-AUC <span class="mono">${fmtNum(lowoR2.pr_auc, 3)}</span> · BSS <span class="mono">${lowoR2.bss != null ? `+${Number(lowoR2.bss).toFixed(2)}` : "—"}</span>
    &nbsp;|&nbsp;
    ${escapeHtml(lowoWxLabel)} ROC-AUC <span class="mono">${fmtNum(lowoWx.roc_auc, 3)}</span> · PR-AUC <span class="mono">${fmtNum(lowoWx.pr_auc, 3)}</span>
  `
  );
}

/* ---------- BOOTSTRAP ---------- */

function bindEvents() {
  document.getElementById("link-verification")?.addEventListener("click", (e) => {
    e.preventDefault();
    setTab(state.activeTab === "verification" ? "outlook" : "verification");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  document.getElementById("brand-home")?.addEventListener("click", (e) => {
    e.preventDefault();
    setTab("outlook");
  });

  document.querySelectorAll("#outlook-segment-picker .seg-btn, #replay-segment-picker .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectSr88Segment(btn.dataset.segment);
    });
  });

  document.querySelectorAll("#outlook-zoom-picker .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.outlookZoom = btn.dataset.zoom === "48h" ? "48h" : "7d";
      state.userPickedZoom = true;
      syncZoomButtons();
      if (state.latest) {
        const c = state.latest.corridors[state.selectedRoute];
        if (c) renderOutlookChart(state.selectedRoute, c);
      }
    });
  });

  document.querySelectorAll("#verif-corridor-picker .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => selectCorridor(btn.dataset.route));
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

  const onUrlChange = () => {
    const next = readUrlState();
    state.selectedRoute = next.route;
    state.verifRoute = next.route;
    state.sr88Segment = next.sr88Segment;
    syncVerifCorridorButtons();
    syncSr88SegmentPickers();
    if (state.latest) {
      renderCorridorTabs();
      renderMobilePassTabs();
      renderMobileHeroCard();
    }
    setTab(next.activeTab, { updateUrl: false });
    syncUrlAndTitle();
  };
  window.addEventListener("popstate", onUrlChange);
  window.addEventListener("hashchange", onUrlChange);

  if (mobileMediaQuery) {
    const onBreakpoint = () => {
      if (!state.userPickedZoom) {
        state.outlookZoom = isMobileViewport() ? "48h" : "7d";
        syncZoomButtons();
      }
      if (state.activeTab === "outlook" && state.latest) {
        const c = state.latest.corridors[state.selectedRoute];
        if (c) renderOutlookChart(state.selectedRoute, c);
      } else if (state.activeTab === "verification" && state.verification) {
        renderVerificationView();
      }
    };
    if (mobileMediaQuery.addEventListener) {
      mobileMediaQuery.addEventListener("change", onBreakpoint);
    } else if (mobileMediaQuery.addListener) {
      mobileMediaQuery.addListener(onBreakpoint);
    }
  }
}

async function init() {
  bindEvents();
  syncVerifCorridorButtons();
  syncZoomButtons();

  const loadingEl = document.getElementById("loading-state");
  const errEl = document.getElementById("error-state");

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
  } catch (err) {
    if (loadingEl) loadingEl.hidden = true;
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = `Unable to load forecast data: ${err.message}`;
    }
    return;
  }

  try {
    if (loadingEl) loadingEl.hidden = true;
    renderHeaderMeta();
    renderCorridorTabs();
    renderMobilePassTabs();
    renderMobileHeroCard();
    syncSr88SegmentPickers();
    syncUrlAndTitle();
    setTab(state.activeTab, { updateUrl: false });
  } catch (err) {
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = `Unable to render forecast view: ${err.message}`;
    }
    console.error("Sierra Pass Outlook render error:", err);
  }
}

init();
