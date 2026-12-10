"use strict";

(async function () {
  const [dataRes, worldRes] = await Promise.all([
    fetch("assets/atlas-data.json?v=7"),
    fetch("assets/world.json"),
  ]);
  const DATA = await dataRes.json();
  const WORLD = await worldRes.json();

  const COUNTRIES_BY_ID = new Map(DATA.countries.map(c => [c.id, c]));
  const YEARLY_MAP = new Map(DATA.yearly.map(y => [y.year, y]));
  const YEARS = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const ADV_TEXT = {
    1: "Level 1: Exercise Normal Precautions",
    2: "Level 2: Exercise Increased Caution",
    3: "Level 3: Reconsider Travel",
    4: "Level 4: Do Not Travel",
  };
  const ADV_PAGE = "https://travel.state.gov/en/international-travel/travel-advisories.html";

  const DISTINCT_HOMES = [
    { short: "Utah", label: "Utah", city: "Salt Lake City & Provo, UT", span: "2015 to Jul 2018", lon: -111.82, lat: 40.67, years: [2016, 2017, 2018], dx: 0, dy: -13, align: "center" },
    { short: "San Francisco", label: "SF / Stanford", city: "San Francisco, CA", span: "2017, 2018 to 2023, Summer 2025", lon: -122.42, lat: 37.77, years: [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2025], dx: -10, dy: -4, align: "right" },
    { short: "Stanford", label: "Stanford", city: "Stanford, CA", span: "Sep 2023 to Jun 2025", lon: -122.17, lat: 37.43, years: [2023, 2024, 2025], dx: -10, dy: 11, align: "right", hideWhenWide: true },
    { short: "London", label: "London", city: "London, UK", span: "Jun to Aug 2024", lon: -0.13, lat: 51.51, years: [2024], dx: 10, dy: -6, align: "left" },
    { short: "Boston", label: "Boston", city: "Cambridge & Boston, MA", span: "Fall 2024, Sep 2025 to May 2026", lon: -71.09, lat: 42.36, years: [2024, 2025, 2026], dx: 10, dy: -9, align: "left" },
    { short: "New York", label: "NYC", city: "Brooklyn, New York", span: "May 2026 to Present", lon: -73.95, lat: 40.72, years: [2026], dx: 10, dy: 9, align: "left" },
  ];

  const ISO2_TO_ID = {
    US: "USA", CA: "CAN", MX: "MEX", GB: "ENG", FR: "FRA", ES: "ESP", PT: "PRT", IT: "ITA",
    DE: "DEU", NL: "NLD", AT: "AUT", CZ: "CZE", DK: "DNK", SE: "SWE", NO: "NOR", FI: "FIN",
    EE: "EST", IS: "ISL", IE: "IRL", GR: "GRC", HR: "HRV", RS: "SRB", MK: "MKD", ME: "MNE",
    TR: "TUR", GE: "GEO", AM: "ARM", AZ: "AZE", KZ: "KAZ", KG: "KGZ", UZ: "UZB", TM: "TKM",
    AE: "ARE", QA: "QAT", OM: "OMN", BH: "BHR", KW: "KWT", SA: "SAU", IL: "ISR", JO: "JOR",
    EG: "EGY", MA: "MAR", SN: "SEN", GN: "GIN", GW: "GNB", CI: "CIV", GH: "GHA", TG: "TGO",
    BJ: "BEN", NG: "NGA", GQ: "GNQ", CM: "CMR", GA: "GAB", CG: "COG", ET: "ETH", DJ: "DJI",
    KE: "KEN", UG: "UGA", RW: "RWA", BI: "BDI", ZA: "ZAF", BW: "BWA", IN: "IND", NP: "NPL",
    BT: "BTN", CN: "CHN", HK: "HKG", JP: "JPN", KR: "KOR", SG: "SGP", VN: "VNM", ID: "IDN",
    CU: "CUB", JM: "JAM", KN: "KNA", AG: "ATG", DM: "DMA", LC: "LCA", BB: "BRB", VC: "VCT",
    GD: "GRD", TT: "TTO", CW: "CUW", SR: "SUR", GY: "GUY", BZ: "BLZ", GT: "GTM", HN: "HND",
    SV: "SLV", NI: "NIC", CR: "CRI", PA: "PAN", CO: "COL", EC: "ECU", PE: "PER", BO: "BOL",
    CL: "CHL", AR: "ARG", UY: "URY", PY: "PRY", BR: "BRA",
  };
  const VERIFIED_2026_IDS = [
    "USA","CAN","MEX","ENG","ISL","FRA","MCO","ITA","SMR","AUT","CZE","POL",
    "UKR","SVK","HUN","ROU","BGR","TUR","GEO","AZE","ARM","MNE","DMA","TTO","SUR","GUY"
  ];

  const REGIONS = {
    global: { lon: -42, lat: 24, scale: 1.0 },
    americas: { lon: -92, lat: 22, scale: 1.25 },
    europe: { lon: 14, lat: 48, scale: 1.75 },
    africa: { lon: 16, lat: 12, scale: 1.35 },
    asia: { lon: 84, lat: 28, scale: 1.35 },
  };

  // Pre-parse flight timestamps for smooth chronological animation
  const FLIGHTS_TIMED = DATA.flights.map(f => ({
    raw: f,
    ms: Date.parse(f[0] + "T12:00:00Z"),
    yr: f[1],
  }));

  const PROFILES = {
    monograph: {
      svgFont: "DM Sans",
      dark: false,
      grid: "#e2e6ec", axis: "#6c7482", ink: "#151921", barTxt: "#ffffff",
      trip: "#b84e3c", nomad: "#b5792b", pct: "#206b59", pctLbl: "#185445",
      fltBar: "#265c8a", fltTxt: "#ffffff", miLine: "#b5792b", miLbl: "#8c5a18",
      cumLine: "#206b59", cumFill: "rgba(32,107,89,0.11)", newBar: "#b84e3c", newLbl: "#993d2d",
      selBg: "rgba(38,92,138,0.08)", selBd: "rgba(38,92,138,0.35)", dotFill: "#ffffff",
      homes: { Utah: "#265c8a", "San Francisco": "#a87a38", Stanford: "#206b59", London: "#674f7d", Cambridge: "#8f4e55", Boston: "#8f4e55", "New York": "#2d6a78" },
      globe: {
        sky0: "#162433", sky1: "#0d1620", sky2: "#070c12",
        intlRgb: "205, 138, 68", domRgb: "132, 174, 212",
        visSatFill: "rgba(74, 152, 132, 0.24)", visSatStroke: "rgba(126, 194, 176, 0.50)",
        mapVis: "#2a6456", mapOcean0: "#203347", mapOcean1: "#101c29",
      },
    },
  };
  const currentTheme = "monograph";

  const params = new URLSearchParams(location.search);
  const initYrParam = params.get("year");
  let selectedYear = (initYrParam && YEARS.includes(Number(initYrParam))) ? Number(initYrParam) : "all";
  let rangeMode = "single";
  let timelineMetric = "nights";
  let heatmapYear = typeof selectedYear === "number" ? selectedYear : 2026;
  let barMode = "dests";
  let visitFilter = "all"; // "all" | "visited" | "unvisited"
  let advFilter = "all";   // "all" | "1" | "2" | "3" | "4"
  let regionFilter = "all";
  let countryQuery = "";
  let highlightRoute = null;

  // Smooth chronological flight playback state
  let playRaf = 0;
  let playHeadMs = null;
  let playLastFrame = 0;

  const $ = sel => document.querySelector(sel);
  const fmt = n => Number(n).toLocaleString("en-US");

  const floatTip = $("#floatTip");
  function showTip(ev, title, sub) {
    floatTip.innerHTML = `<div class="ft-title">${title}</div>${sub ? `<div class="ft-sub">${sub}</div>` : ""}`;
    floatTip.classList.add("show");
    moveTip(ev);
  }
  function moveTip(ev) {
    const pad = 12;
    let x = ev.clientX + 12;
    let y = ev.clientY - 12;
    const rect = floatTip.getBoundingClientRect();
    if (x + rect.width + pad > window.innerWidth) x = ev.clientX - rect.width - 12;
    if (y + rect.height + pad > window.innerHeight) y = window.innerHeight - rect.height - pad;
    if (y < pad) y = pad;
    floatTip.style.left = x + "px";
    floatTip.style.top = y + "px";
  }
  function hideTip() { floatTip.classList.remove("show"); }

  const globeTip = $("#globeTooltip");
  const inspector = $("#inspectorCard");

  function openInspector(kind, title, bodyHtml, chips) {
    $("#inspKind").textContent = kind;
    $("#inspName").textContent = title;
    $("#inspBody").innerHTML = bodyHtml;
    $("#inspChips").innerHTML = (chips || []).map(c =>
      `<span class="inspector-chip ${c.cls || ''}">${c.text || c}</span>`
    ).join("");
    inspector.classList.add("open");
  }

  $("#inspClose").addEventListener("click", () => {
    inspector.classList.remove("open");
    globe.setState({ selectedCountryId: null, highlightRoute: null });
    highlightRoute = null;
  });

  function showCountryInspector(rec, fallbackProp) {
    if (rec) {
      const advLine = rec.adv
        ? `U.S. Advisory: <a href="${rec.advUrl || ADV_PAGE}" target="_blank" rel="noopener">${ADV_TEXT[rec.adv]}</a>`
        : rec.advReg
        ? `U.S. Advisory: <a href="${rec.advUrl || ADV_PAGE}" target="_blank" rel="noopener">Varies by region</a>`
        : "";
      const visitLine = rec.visited
        ? `First visited in <strong>${rec.first}</strong>${rec.other ? `. Other visits: ${rec.other}` : ""}.`
        : "Not yet visited.";
      const chips = [
        { text: rec.region },
        rec.visited ? { text: `Visited · ${rec.first}` } : { text: "To Visit" },
      ];
      if (rec.adv) chips.push({ text: `Level ${rec.adv}`, cls: rec.adv === 4 ? "l4" : "" });
      openInspector(rec.visited ? "Visited" : "To Visit", rec.name, `${visitLine}${advLine ? "<br>" + advLine : ""}`, chips);
    } else if (fallbackProp) {
      openInspector("Territory", fallbackProp.name, `Region: ${fallbackProp.region || "World"}.`, [fallbackProp.region || "World"]);
    }
  }

  const ICON_PAUSE = '<svg width="12" height="12" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><rect x="2.5" y="2" width="3.2" height="10" rx="0.8"/><rect x="8.3" y="2" width="3.2" height="10" rx="0.8"/></svg>';
  const ICON_PLAY = '<svg width="12" height="12" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><polygon points="3.5,1.8 12.2,7 3.5,12.2"/></svg>';
  function syncSpinButton(isSpin) {
    const b = $("#btnSpin");
    if (!b) return;
    b.classList.toggle("active", isSpin);
    b.innerHTML = isSpin ? ICON_PAUSE : ICON_PLAY;
    b.setAttribute("aria-label", isSpin ? "Pause globe spin" : "Play globe spin");
    b.setAttribute("title", isSpin ? "Pause spin" : "Play spin");
  }

  const globe = new CelestialGlobe($("#globeStage"), WORLD.features, {
    onSpinChange: isSpin => syncSpinButton(isSpin),
    onHover: (hit, x, y) => {
      if (!hit) { globeTip.classList.remove("show"); return; }
      let label = "", sub = "";
      if (hit.kind === "home") {
        label = hit.data.city;
        sub = hit.data.span;
      } else if (hit.kind === "airport") {
        label = `${hit.data.c} · ${hit.data.city}`;
        sub = `${hit.data.yearCount} legs in view (${hit.data.cnt} all-time)`;
      } else if (hit.kind === "country") {
        const rec = COUNTRIES_BY_ID.get(hit.data.id);
        label = rec ? rec.name : hit.data.name;
        const advTag = rec && rec.adv ? ` · Level ${rec.adv}` : "";
        sub = rec ? (rec.visited ? `Visited ${rec.first}${advTag}` : `To Visit${advTag}`) : "Territory";
      }
      globeTip.innerHTML = `${label}<span class="tt-sub">${sub}</span>`;
      globeTip.style.left = x + "px";
      globeTip.style.top = y + "px";
      globeTip.classList.add("show");
    },
    onSelect: hit => {
      if (!hit) {
        inspector.classList.remove("open");
        globe.setState({ selectedCountryId: null });
        return;
      }
      if (hit.kind === "home") {
        openInspector("Home Base", hit.data.city, `${hit.data.span}.`, ["Residence"]);
      } else if (hit.kind === "airport") {
        const ap = hit.data;
        const conns = new Map();
        for (const fl of DATA.flights) {
          if (fl[2] === ap.c) conns.set(fl[3], (conns.get(fl[3]) || 0) + 1);
          else if (fl[3] === ap.c) conns.set(fl[2], (conns.get(fl[2]) || 0) + 1);
        }
        const top3 = [...conns.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
          .map(([c, n]) => `${c} (${n})`).join(", ");
        openInspector("Airport", `${ap.city} (${ap.c})`, `${ap.country}. ${ap.cnt} recorded legs.${top3 ? "<br>Top links: " + top3 : ""}`, [`${ap.cnt} All-Time`]);
      } else if (hit.kind === "country") {
        globe.setState({ selectedCountryId: hit.data.id });
        showCountryInspector(COUNTRIES_BY_ID.get(hit.data.id), hit.data);
      }
    },
  });

  function getFilteredData() {
    let fls = [];
    const visitedSet = new Set();
    const newSet = new Set();
    let homes = [];
    let overland = [];
    let scopeTitle = "All Time";
    let scopeSub = "";

    if (playHeadMs !== null) {
      const dObj = new Date(playHeadMs);
      const yr = dObj.getUTCFullYear();
      const mo = MONTHS[dObj.getUTCMonth()];
      fls = FLIGHTS_TIMED.filter(x => x.ms <= playHeadMs).map(x => x.raw);
      for (const c of DATA.countries) {
        if (!c.visited) continue;
        if (c.firstYear < yr) visitedSet.add(c.id);
        else if (c.firstYear === yr) {
          // Reveal new countries cleanly as flights reach them or by year progress
          visitedSet.add(c.id);
          newSet.add(c.id);
        }
      }
      homes = DISTINCT_HOMES.filter(h => h.years.some(y => y <= yr));
      if (yr === 2026 && dObj.getUTCMonth() >= 6) overland = DATA.overland;
      const mi = fls.reduce((s, f) => s + f[4], 0);
      scopeTitle = `${mo} ${yr}`;
      scopeSub = `${fmt(fls.length)} flights · ${fmt(mi)} mi · ${visitedSet.size} countries`;
    } else if (selectedYear === "all") {
      fls = DATA.flights;
      for (const c of DATA.countries) {
        if (!c.visited) continue;
        visitedSet.add(c.id);
        if (c.firstYear === 2026) newSet.add(c.id);
      }
      homes = DISTINCT_HOMES;
      overland = DATA.overland;
      scopeTitle = "All Time";
      scopeSub = `${fmt(DATA.totals.flights)} flights · ${fmt(DATA.totals.miles)} mi · 132 countries`;
    } else if (selectedYear === "pre2016") {
      fls = DATA.flights.filter(f => f[1] < 2016);
      for (const c of DATA.countries) {
        if (c.visited && c.firstYear < 2016) visitedSet.add(c.id);
      }
      homes = DISTINCT_HOMES.filter(h => h.short === "Utah");
      scopeTitle = "2005-2015";
      scopeSub = `${fls.length} flights · ${fmt(fls.reduce((s, f) => s + f[4], 0))} mi · ${visitedSet.size} countries`;
    } else {
      const yr = Number(selectedYear);
      if (rangeMode === "cumulative") {
        fls = DATA.flights.filter(f => f[1] <= yr);
        for (const c of DATA.countries) {
          if (!c.visited) continue;
          if (c.firstYear <= yr) visitedSet.add(c.id);
          if (c.firstYear === yr) newSet.add(c.id);
        }
        homes = DISTINCT_HOMES.filter(h => h.years.some(y => y <= yr));
        if (yr >= 2026) overland = DATA.overland;
        scopeTitle = `Through ${yr}`;
        scopeSub = `${fmt(fls.length)} flights · ${visitedSet.size} countries`;
      } else {
        fls = DATA.flights.filter(f => f[1] === yr);
        for (const c of DATA.countries) {
          if (!c.visited) continue;
          if (c.firstYear === yr || (c.years && c.years.includes(yr))) visitedSet.add(c.id);
          if (c.firstYear === yr) newSet.add(c.id);
        }
        for (const f of fls) {
          const a1 = DATA.airports[f[2]];
          const a2 = DATA.airports[f[3]];
          if (a1 && ISO2_TO_ID[a1.iso]) visitedSet.add(ISO2_TO_ID[a1.iso]);
          if (a2 && ISO2_TO_ID[a2.iso]) visitedSet.add(ISO2_TO_ID[a2.iso]);
        }
        if (yr === 2026) {
          for (const cid of VERIFIED_2026_IDS) visitedSet.add(cid);
        }
        homes = DISTINCT_HOMES.filter(h => h.years.includes(yr));
        if (yr === 2026) overland = DATA.overland;
        const ys = YEARLY_MAP.get(yr);
        scopeTitle = String(yr);
        scopeSub = `${ys.flights} flights · ${fmt(ys.miles)} mi · ${ys.awayNights} nights away (${ys.pctAway}%)`;
      }
    }

    const apCnt = new Map();
    for (const f of fls) {
      apCnt.set(f[2], (apCnt.get(f[2]) || 0) + 1);
      apCnt.set(f[3], (apCnt.get(f[3]) || 0) + 1);
    }
    const activeAirports = [];
    for (const [code, cnt] of apCnt.entries()) {
      const base = DATA.airports[code];
      if (base) activeAirports.push({ ...base, yearCount: cnt });
    }
    return { fls, visitedSet, newSet, homes, overland, activeAirports, scopeTitle, scopeSub };
  }

  function renderKPIs(view) {
    const t = DATA.totals;
    let flightsVal, flightsSub, milesVal, milesSub, nightsVal, nightsSub, countriesVal, countriesSub, airportsVal, airportsSub, homesVal, homesSub;

    if (playHeadMs !== null) {
      const yr = new Date(playHeadMs).getUTCFullYear();
      const ys = YEARLY_MAP.get(yr) || YEARLY_MAP.get(2026);
      const mi = view.fls.reduce((s, f) => s + f[4], 0);
      const cumN = DATA.yearly.filter(y => y.year <= yr).reduce((s, y) => s + y.awayNights, 0);
      flightsVal = fmt(view.fls.length);
      flightsSub = `Through ${view.scopeTitle}`;
      milesVal = fmt(mi);
      milesSub = `${(mi / 24901).toFixed(1)}x Earth`;
      nightsVal = fmt(cumN);
      nightsSub = `Cumulative since 2016`;
      countriesVal = String(view.visitedSet.size);
      countriesSub = `+${ys.newCountries} in ${yr}`;
      airportsVal = String(view.activeAirports.length);
      airportsSub = `Unique airports`;
      homesVal = ys.homeBases.length === 1 ? ys.homeBases[0] : `${ys.homeBases.length} Cities`;
      homesSub = ys.homeBases.join(" & ");
    } else if (selectedYear === "all") {
      flightsVal = fmt(t.flights);
      flightsSub = `${t.intlFlights} intl · ${t.domesticFlights} domestic`;
      milesVal = fmt(t.miles);
      milesSub = `${t.earthLaps}x Earth · ${(t.miles / 238855).toFixed(1)}x Moon`;
      nightsVal = fmt(t.awayNights11y);
      nightsSub = `${t.pctAway11y}% of 2016-2026`;
      countriesVal = String(t.countries);
      countriesSub = `${t.unvisited} to visit`;
      airportsVal = String(t.airports);
      airportsSub = "Across 6 continents";
      homesVal = "6 Cities";
      homesSub = "UT, SF, Stanford, LON, BOS, NYC";
    } else if (selectedYear === "pre2016") {
      const mi = view.fls.reduce((s, f) => s + f[4], 0);
      flightsVal = fmt(view.fls.length);
      flightsSub = "2005-2015 flights";
      milesVal = fmt(mi);
      milesSub = `${(mi / 24901).toFixed(2)}x Earth`;
      nightsVal = "--";
      nightsSub = "Tracked from 2016";
      countriesVal = String(view.visitedSet.size);
      countriesSub = "Early trips";
      airportsVal = String(view.activeAirports.length);
      airportsSub = "Unique airports";
      homesVal = "Utah";
      homesSub = "CO, MD, UT";
    } else {
      const yr = Number(selectedYear);
      const ys = YEARLY_MAP.get(yr);
      const mi = view.fls.reduce((s, f) => s + f[4], 0);
      const intl = view.fls.filter(f => f[5]).length;
      if (rangeMode === "cumulative") {
        const cumN = DATA.yearly.filter(y => y.year <= yr).reduce((s, y) => s + y.awayNights, 0);
        const totN = DATA.yearly.filter(y => y.year <= yr).reduce((s, y) => s + y.totalNights, 0);
        flightsVal = fmt(view.fls.length);
        flightsSub = `+${ys.flights} in ${yr}`;
        milesVal = fmt(mi);
        milesSub = `${(mi / 24901).toFixed(1)}x Earth`;
        nightsVal = fmt(cumN);
        nightsSub = `${((100 * cumN) / totN).toFixed(1)}% since 2016`;
        countriesVal = String(ys.cumCountries);
        countriesSub = `+${ys.newCountries} in ${yr}`;
        airportsVal = String(view.activeAirports.length);
        airportsSub = `Through ${yr}`;
        homesVal = ys.homeBases.length === 1 ? ys.homeBases[0] : `${ys.homeBases.length} Cities`;
        homesSub = ys.homeBases.join(" & ");
      } else {
        flightsVal = String(ys.flights);
        flightsSub = `${intl} intl · ${ys.flights - intl} domestic`;
        milesVal = fmt(ys.miles);
        milesSub = `${(ys.miles / 24901).toFixed(2)}x Earth`;
        nightsVal = String(ys.awayNights);
        nightsSub = `${ys.pctAway}% (${ys.homeNights} home)`;
        countriesVal = String(ys.countriesCount);
        countriesSub = `+${ys.newCountries} new · ${ys.cumCountries} total`;
        airportsVal = String(ys.airports);
        airportsSub = `Airports in ${yr}`;
        homesVal = ys.homeBases.length === 1 ? ys.homeBases[0] : `${ys.homeBases.length} Cities`;
        homesSub = ys.homeBases.join(" & ");
      }
    }

    const cards = [
      { lbl: "Flights", val: flightsVal, sub: flightsSub, tone: "tone-navy" },
      { lbl: "Miles", val: milesVal, sub: milesSub, tone: "tone-ochre" },
      { lbl: "Nights Away", val: nightsVal, sub: nightsSub, tone: "tone-terra" },
      { lbl: "Countries", val: countriesVal, sub: countriesSub, tone: "tone-pine" },
      { lbl: "Airports", val: airportsVal, sub: airportsSub, tone: "tone-navy" },
      { lbl: "Home Bases", val: homesVal, sub: homesSub, tone: "" },
    ];
    $("#kpiStrip").innerHTML = cards.map(c => `
      <div class="kpi-card ${c.tone}">
        <div class="kpi-label">${c.lbl}</div>
        <div class="kpi-val">${c.val}</div>
        <div class="kpi-sub">${c.sub}</div>
      </div>
    `).join("");
  }

  function renderTimelineChart() {
    const T = PROFILES[currentTheme] || PROFILES.silver;
    const svg = $("#timelineSvg");
    const legend = $("#chartLegendItems");
    const W = 960, H = 276;
    const padL = 46, padR = 48, padT = 30, padB = 36;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const step = plotW / DATA.yearly.length;
    const barW = Math.min(44, step * 0.54);
    const gridTicks = 4;
    let out = [];

    if (timelineMetric === "nights") {
      legend.innerHTML = `
        <span class="legend-swatch"><i class="legend-box" style="background:${T.trip}"></i>Trip Nights</span>
        <span class="legend-swatch"><i class="legend-box" style="background:${T.nomad}"></i>Between Homes</span>
        <span class="legend-swatch"><i class="legend-line" style="background:${T.pct}"></i>Share Of Year (%)</span>
      `;
      const maxN = 180;
      for (let i = 0; i <= gridTicks; i++) {
        const v = Math.round((maxN / gridTicks) * i);
        const y = padT + plotH - (v / maxN) * plotH;
        out.push(`<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${T.grid}" stroke-dasharray="${i === 0 ? '' : '3,4'}" />`);
        out.push(`<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="${T.axis}" font-size="10.5" font-family="${T.svgFont}">${v}</text>`);
      }
      const linePts = [];
      DATA.yearly.forEach((d, idx) => {
        const cx = padL + idx * step + step / 2;
        const bx = cx - barW / 2;
        const isSel = selectedYear === d.year;
        const tripN = d.awayNights - d.nomadNights;
        const tripH = (tripN / maxN) * plotH;
        const nomadH = (d.nomadNights / maxN) * plotH;
        const totH = tripH + nomadH;
        const yTop = padT + plotH - totH;

        out.push(`<g class="tl-bar" data-year="${d.year}" style="cursor:pointer">`);
        if (isSel) out.push(`<rect x="${bx - 5}" y="${padT - 6}" width="${barW + 10}" height="${plotH + 12}" rx="6" fill="${T.selBg}" stroke="${T.selBd}" />`);
        out.push(`<rect x="${bx}" y="${padT + plotH - tripH}" width="${barW}" height="${tripH}" rx="4" fill="${T.trip}" opacity="${isSel || selectedYear === 'all' ? '0.94' : '0.45'}" />`);
        if (d.nomadNights > 0) out.push(`<rect x="${bx}" y="${yTop}" width="${barW}" height="${nomadH}" rx="3" fill="${T.nomad}" opacity="${isSel || selectedYear === 'all' ? '0.95' : '0.48'}" />`);
        const txtY = totH >= 32 ? (padT + plotH - 10) : (yTop - 16);
        out.push(`<text x="${cx}" y="${txtY}" text-anchor="middle" fill="${totH >= 32 ? T.barTxt : T.ink}" font-size="11" font-weight="600" font-family="${T.svgFont}">${d.awayNights}</text>`);
        out.push(`<text x="${cx}" y="${H - 10}" text-anchor="middle" fill="${isSel ? T.ink : T.axis}" font-size="11" font-weight="${isSel ? '600' : '400'}" font-family="${T.svgFont}">${d.year}</text>`);
        out.push(`</g>`);
        linePts.push([cx, padT + plotH - (d.pctAway / 48) * plotH, d.pctAway]);
      });
      [0, 24, 48].forEach(p => {
        const y = padT + plotH - (p / 48) * plotH;
        out.push(`<text x="${W - padR + 8}" y="${y + 4}" fill="${T.pctLbl}" font-size="10.5" font-weight="500" font-family="${T.svgFont}">${p}%</text>`);
      });
      out.push(`<path d="${linePts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")}" fill="none" stroke="${T.pct}" stroke-width="2.1" pointer-events="none" />`);
      linePts.forEach(([x, y, pct]) => {
        out.push(`<circle cx="${x}" cy="${y}" r="3.6" fill="${T.dotFill}" stroke="${T.pct}" stroke-width="2" pointer-events="none" />`);
        out.push(`<text x="${x}" y="${y - 9}" text-anchor="middle" fill="${T.pctLbl}" font-size="10" font-weight="600" font-family="${T.svgFont}" pointer-events="none">${pct.toFixed(0)}%</text>`);
      });
    } else if (timelineMetric === "flights") {
      legend.innerHTML = `
        <span class="legend-swatch"><i class="legend-box" style="background:${T.fltBar}"></i>Flights</span>
        <span class="legend-swatch"><i class="legend-line" style="background:${T.miLine}"></i>Miles</span>
      `;
      const maxF = 84, maxM = 115000;
      for (let i = 0; i <= gridTicks; i++) {
        const v = Math.round((maxF / gridTicks) * i);
        const y = padT + plotH - (v / maxF) * plotH;
        out.push(`<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${T.grid}" stroke-dasharray="${i === 0 ? '' : '3,4'}" />`);
        out.push(`<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="${T.axis}" font-size="10.5" font-family="${T.svgFont}">${v}</text>`);
      }
      [0, 50, 100].forEach(k => {
        const y = padT + plotH - ((k * 1000) / maxM) * plotH;
        out.push(`<text x="${W - padR + 8}" y="${y + 4}" fill="${T.miLbl}" font-size="10.5" font-weight="500" font-family="${T.svgFont}">${k}k</text>`);
      });
      const linePts = [];
      DATA.yearly.forEach((d, idx) => {
        const cx = padL + idx * step + step / 2;
        const bx = cx - barW / 2;
        const isSel = selectedYear === d.year;
        const bh = (d.flights / maxF) * plotH;
        const yTop = padT + plotH - bh;
        out.push(`<g class="tl-bar" data-year="${d.year}" style="cursor:pointer">`);
        if (isSel) out.push(`<rect x="${bx - 5}" y="${padT - 6}" width="${barW + 10}" height="${plotH + 12}" rx="6" fill="${T.selBg}" stroke="${T.selBd}" />`);
        out.push(`<rect x="${bx}" y="${yTop}" width="${barW}" height="${bh}" rx="4" fill="${T.fltBar}" opacity="${isSel || selectedYear === 'all' ? '0.92' : '0.45'}" />`);
        out.push(`<text x="${cx}" y="${padT + plotH - 10}" text-anchor="middle" fill="${T.fltTxt}" font-size="11" font-weight="600" font-family="${T.svgFont}">${d.flights}</text>`);
        out.push(`<text x="${cx}" y="${H - 10}" text-anchor="middle" fill="${isSel ? T.ink : T.axis}" font-size="11" font-weight="${isSel ? '600' : '400'}" font-family="${T.svgFont}">${d.year}</text>`);
        out.push(`</g>`);
        linePts.push([cx, padT + plotH - (d.miles / maxM) * plotH, Math.round(d.miles / 1000) + "k"]);
      });
      out.push(`<path d="${linePts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")}" fill="none" stroke="${T.miLine}" stroke-width="2.2" pointer-events="none" />`);
      linePts.forEach(([x, y, lbl]) => {
        out.push(`<circle cx="${x}" cy="${y}" r="3.8" fill="${T.dotFill}" stroke="${T.miLine}" stroke-width="2" pointer-events="none" />`);
        out.push(`<text x="${x}" y="${y - 9}" text-anchor="middle" fill="${T.miLbl}" font-size="10" font-weight="600" font-family="${T.svgFont}" pointer-events="none">${lbl}</text>`);
      });
    } else {
      legend.innerHTML = `
        <span class="legend-swatch"><i class="legend-line" style="background:${T.cumLine}"></i>Cumulative Countries</span>
        <span class="legend-swatch"><i class="legend-box" style="background:${T.newBar}"></i>Added That Year</span>
      `;
      const maxC = 148;
      for (let i = 0; i <= gridTicks; i++) {
        const v = Math.round((maxC / gridTicks) * i);
        const y = padT + plotH - (v / maxC) * plotH;
        out.push(`<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${T.grid}" stroke-dasharray="${i === 0 ? '' : '3,4'}" />`);
        out.push(`<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="${T.axis}" font-size="10.5" font-family="${T.svgFont}">${v}</text>`);
      }
      const areaPts = DATA.yearly.map((d, idx) => [padL + idx * step + step / 2, padT + plotH - (d.cumCountries / maxC) * plotH, d]);
      const poly = `M${areaPts[0][0]},${padT + plotH} ` + areaPts.map(p => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ") + ` L${areaPts[areaPts.length - 1][0]},${padT + plotH} Z`;
      out.push(`<path d="${poly}" fill="${T.cumFill}" />`);
      out.push(`<path d="${areaPts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")}" fill="none" stroke="${T.cumLine}" stroke-width="2.3" />`);
      areaPts.forEach(([cx, cy, d]) => {
        const isSel = selectedYear === d.year;
        const newH = (d.newCountries / maxC) * plotH;
        out.push(`<g class="tl-bar" data-year="${d.year}" style="cursor:pointer">`);
        if (d.newCountries > 0) {
          const barTop = padT + plotH - newH;
          out.push(`<rect x="${cx - 13}" y="${barTop}" width="26" height="${newH}" rx="3" fill="${T.newBar}" opacity="${isSel || selectedYear === 'all' ? '0.9' : '0.45'}" />`);
          if (barTop - cy > 16) out.push(`<text x="${cx}" y="${barTop - 4}" text-anchor="middle" fill="${T.newLbl}" font-size="10" font-weight="600" font-family="${T.svgFont}">+${d.newCountries}</text>`);
        }
        out.push(`<circle cx="${cx}" cy="${cy}" r="${isSel ? 5 : 3.8}" fill="${T.dotFill}" stroke="${isSel ? T.nomad : T.cumLine}" stroke-width="2" />`);
        out.push(`<text x="${cx}" y="${cy - 10}" text-anchor="middle" fill="${T.ink}" font-size="11" font-weight="600" font-family="${T.svgFont}">${d.cumCountries}</text>`);
        out.push(`<text x="${cx}" y="${H - 10}" text-anchor="middle" fill="${isSel ? T.ink : T.axis}" font-size="11" font-weight="${isSel ? '600' : '400'}" font-family="${T.svgFont}">${d.year}</text>`);
        out.push(`</g>`);
      });
    }

    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = out.join("");
    svg.querySelectorAll(".tl-bar").forEach(g => {
      const yr = Number(g.dataset.year);
      const d = YEARLY_MAP.get(yr);
      g.addEventListener("mouseenter", ev => {
        showTip(ev, `${yr} · ${d.homeBases.join(" / ")}`, `${d.awayNights} away (${d.pctAway}%) · ${d.flights} flights · ${fmt(d.miles)} mi · ${d.cumCountries} countries`);
      });
      g.addEventListener("mousemove", moveTip);
      g.addEventListener("mouseleave", hideTip);
      g.addEventListener("click", () => { stopPlay(); selectYear(selectedYear === yr ? "all" : yr); });
    });
  }

  function renderHomeRibbon() {
    const T = PROFILES[currentTheme] || PROFILES.silver;
    const startMs = Date.parse("2016-01-01T00:00:00Z");
    const endMs = Date.parse("2026-12-31T00:00:00Z");
    const spanMs = endMs - startMs;
    const ABBR = { "San Francisco": "SF", "Stanford": "Stanford", "Cambridge": "BOS", "Boston": "Boston", "New York": "NYC", "London": "LON", "Utah": "Utah" };
    const ERA_COLORS = T.homes;
    const segs = [];
    for (const era of DATA.homes) {
      const s = Math.max(startMs, Date.parse(era.start + "T00:00:00Z"));
      const e = Math.min(endMs, Date.parse(era.end + "T00:00:00Z"));
      if (e <= s) continue;
      const pct = ((e - s) / spanMs) * 100;
      const days = Math.round((e - s) / 86400000) + 1;
      const label = era.nomad ? "" : (pct > 6.4 ? era.short : (pct > 3.5 ? (ABBR[era.short] || "") : ""));
      const col = ERA_COLORS[era.short] || era.color;
      const narrowCls = pct < 12 ? " narrow" : "";
      segs.push(`<div class="home-seg ${era.nomad ? 'nomad' : ''}${narrowCls}" style="width:${pct.toFixed(3)}%;${era.nomad ? '' : 'background:' + col}" data-era="${era.id}" data-days="${days}">${label}</div>`);
    }
    $("#homesRibbon").innerHTML = segs.join("");
    const eraById = new Map(DATA.homes.map(e => [e.id, e]));
    $("#homesRibbon").querySelectorAll(".home-seg").forEach(el => {
      const era = eraById.get(el.dataset.era);
      el.addEventListener("mouseenter", ev => showTip(ev, era.city, `${era.start} to ${era.end} (${fmt(el.dataset.days)} days)`));
      el.addEventListener("mousemove", moveTip);
      el.addEventListener("mouseleave", hideTip);
      el.addEventListener("click", () => {
        globe.flyTo(era.lon, era.lat, 1.85);
        $("#globeStage").scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
    $("#homesScale").innerHTML = YEARS.map(y => `<span>${y}</span>`).join("");
    const legendEntries = [
      { name: "Utah", color: ERA_COLORS.Utah },
      { name: "San Francisco", color: ERA_COLORS["San Francisco"] },
      { name: "Stanford", color: ERA_COLORS.Stanford },
      { name: "London", color: ERA_COLORS.London },
      { name: "Cambridge & Boston", color: ERA_COLORS.Boston },
      { name: "New York", color: ERA_COLORS["New York"] },
      { name: "Between Homes", striped: true },
    ];
    $("#homesLegend").innerHTML = legendEntries.map(l => `
      <span class="legend-swatch"><i class="legend-box" style="${l.striped ? `background:repeating-linear-gradient(-45deg,${T.trip},${T.trip} 3px,rgba(0,0,0,0.3) 3px,rgba(0,0,0,0.3) 6px)` : 'background:' + l.color}"></i>${l.name}</span>
    `).join("");
  }

  function renderHeatmap() {
    const arr = DATA.calendar[String(heatmapYear)];
    const ys = YEARLY_MAP.get(heatmapYear);
    if (!arr || !ys) return;
    $("#hmYearTabs").innerHTML = YEARS.map(y => `<button class="seg-tab ${y === heatmapYear ? 'active' : ''}" data-hmyr="${y}">${y}</button>`).join("");
    $("#hmYearTabs").querySelectorAll("button").forEach(b => {
      b.addEventListener("click", () => { heatmapYear = Number(b.dataset.hmyr); renderHeatmap(); });
    });
    $("#hmStatsRow").innerHTML = `
      <span><strong>${ys.awayNights}</strong> away (${ys.pctAway}%)</span>
      <span><strong>${ys.homeNights}</strong> home</span>
      <span>Home: <strong>${ys.homeBases.join(" & ")}</strong></span>
    `;
    $("#hmPrecisionBadge").textContent = heatmapYear === 2026 ? "Daily log (2026)" : "Flights + residence log";

    const daysInMonth = [31, (heatmapYear % 4 === 0 ? 29 : 28), 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const stLabel = { H: "Home", A: "Away", N: "Between Homes", R: "Red-Eye", E: "Estimated", B: "Booked" };
    let idx = 0;
    const rowsHtml = [];
    for (let m = 0; m < 12; m++) {
      const cells = [];
      for (let d = 1; d <= 31; d++) {
        if (d > daysInMonth[m]) cells.push(`<div class="hm-cell empty"></div>`);
        else {
          const [st, pIdx, hmStr] = arr[idx++];
          const place = DATA.places[pIdx];
          cells.push(`<div class="hm-cell st-${st}" data-dt="${MONTHS[m]} ${d}, ${heatmapYear}" data-st="${stLabel[st] || 'Away'}" data-pl="${place.replace(/"/g, '&quot;')}" data-hm="${hmStr}"></div>`);
        }
      }
      rowsHtml.push(`<div class="hm-row"><div class="hm-month-label">${MONTHS[m]}</div>${cells.join("")}</div>`);
    }
    $("#hmGrid").innerHTML = rowsHtml.join("");
    $("#hmGrid").querySelectorAll(".hm-cell:not(.empty)").forEach(cell => {
      cell.addEventListener("mouseenter", ev => showTip(ev, `${cell.dataset.dt} · ${cell.dataset.st}`, `${cell.dataset.pl} (Home: ${cell.dataset.hm})`));
      cell.addEventListener("mousemove", moveTip);
      cell.addEventListener("mouseleave", hideTip);
    });
  }

  function renderBars() {
    const list = $("#barList");
    let items = [], unit = "", tone = "";

    if (barMode === "dests") {
      items = (typeof selectedYear === "number" ? YEARLY_MAP.get(selectedYear).topDests : DATA.topAllTimeDests)
        .map(d => ({ name: d.name, sub: "", val: d.nights }));
      unit = " nights";
    } else if (barMode === "airports") {
      items = DATA.topAirports.map(a => ({ name: a.city, sub: a.code, val: a.count, code: a.code }));
      unit = " legs";
      tone = "pine";
    } else {
      items = DATA.topRoutes.map(r => ({ name: `${r.from} - ${r.to}`, sub: r.label, val: r.count, route: r }));
      unit = " legs";
      tone = "slate";
    }

    $("#barCount").textContent = `${items.length} total`;
    const maxVal = Math.max(1, ...items.map(i => i.val));
    list.innerHTML = items.map((it, idx) => `
      <div class="bar-item" data-idx="${idx}">
        <div class="bar-name" title="${it.name}">${it.name}${it.sub ? `<small>${it.sub}</small>` : ""}</div>
        <div class="bar-track"><div class="bar-fill ${tone}" style="width:${(it.val / maxVal) * 100}%"></div></div>
        <div class="bar-val">${it.val}${unit}</div>
      </div>
    `).join("");

    list.querySelectorAll(".bar-item").forEach((el, idx) => {
      const it = items[idx];
      el.addEventListener("click", () => {
        if (it.code && DATA.airports[it.code]) {
          const ap = DATA.airports[it.code];
          globe.flyTo(ap.lon, ap.lat, 1.9);
          $("#globeStage").scrollIntoView({ behavior: "smooth", block: "center" });
        } else if (it.route) {
          focusRoute(it.route.from, it.route.to, it.route.miles, it.route.label);
        }
      });
    });
  }

  function focusRoute(fromCode, toCode, miles, label) {
    const a1 = DATA.airports[fromCode], a2 = DATA.airports[toCode];
    if (!a1 || !a2) return;
    stopPlay();
    if (selectedYear !== "all") selectYear("all");
    highlightRoute = { from: fromCode, to: toCode };
    globe.setState({ highlightRoute });
    const mid = d3.geoInterpolate([a1.lon, a1.lat], [a2.lon, a2.lat])(0.5);
    globe.flyTo(mid[0], mid[1], miles > 5000 ? 1.05 : 1.45);
    $("#globeStage").scrollIntoView({ behavior: "smooth", block: "center" });
    openInspector("Route", `${fromCode} to ${toCode}`, `${label} · <strong>${fmt(miles)} mi</strong>.`, [`${fmt(miles)} mi`]);
  }

  function renderLongestAndMilestones() {
    $("#longestCount").textContent = `${DATA.longestRoutes.length} routes`;
    $("#longestList").innerHTML = DATA.longestRoutes.map((r, i) => `
      <div class="route-row" data-ridx="${i}">
        <div>
          <div class="route-codes">${r.from} -> ${r.to}</div>
          <div class="route-city">${r.label}</div>
        </div>
        <div class="route-miles">
          ${fmt(r.miles)} mi
          <span class="route-date">${r.date}</span>
        </div>
      </div>
    `).join("");

    $("#longestList").querySelectorAll(".route-row").forEach((el, idx) => {
      const r = DATA.longestRoutes[idx];
      el.addEventListener("click", () => focusRoute(r.from, r.to, r.miles, r.label));
    });

    const t = DATA.totals;
    $("#milestonesRow").innerHTML = [
      { n: "50 / 50", l: "U.S. States" },
      { n: `${t.nationalParks} / 63`, l: "Nat'l Parks" },
      { n: String(t.scubaDives), l: "SCUBA Dives" },
    ].map(m => `<div class="milestone-tile"><div class="milestone-num">${m.n}</div><div class="milestone-lbl">${m.l}</div></div>`).join("");
  }

  function normalizeRegion(reg) {
    if (reg === "North America" || reg === "South America") return "Americas";
    if (reg === "Seven seas (open ocean)") return "Africa";
    return reg || "Other";
  }

  function renderCountries() {
    const q = countryQuery.trim().toLowerCase();
    const list = DATA.countries
      .filter(c => {
        if (visitFilter === "visited" && !c.visited) return false;
        if (visitFilter === "unvisited" && c.visited) return false;
        if (advFilter !== "all" && String(c.adv || "") !== advFilter) return false;
        if (regionFilter !== "all" && normalizeRegion(c.region) !== regionFilter) return false;
        if (q && !c.name.toLowerCase().includes(q) && !String(c.first).toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    $("#countryCountBadge").textContent = `${list.length} of ${DATA.countries.length}`;
    $("#countryGrid").innerHTML = list.map(c => {
      const lvlCls = c.adv ? `lvl-${c.adv}` : (c.id === "USA" ? "lvl-home" : "lvl-reg");
      const lvlLbl = c.adv ? `L${c.adv}` : (c.id === "USA" ? "Home" : (c.advReg ? "Reg" : "--"));
      const lvlTitle = c.adv ? ADV_TEXT[c.adv] : (c.id === "USA" ? "Home country" : (c.advReg ? "Varies by region" : "No level"));
      const meta = c.visited ? c.first : "To Visit";
      return `
        <button class="country-chip ${c.visited ? '' : 'unvisited'}" data-cid="${c.id}" title="${c.name} · ${lvlTitle}">
          <span class="country-chip-left">
            <span class="country-chip-name">${c.name}</span>
            <span class="country-chip-meta">${meta}</span>
          </span>
          <span class="level-pill ${lvlCls}">${lvlLbl}</span>
        </button>
      `;
    }).join("");

    $("#countryGrid").querySelectorAll(".country-chip").forEach(btn => {
      btn.addEventListener("click", () => {
        const rec = COUNTRIES_BY_ID.get(btn.dataset.cid);
        if (!rec) return;
        stopPlay();
        if (selectedYear !== "all") selectYear("all");
        globe.setState({ selectedCountryId: rec.id });
        globe.flyTo(rec.lon, rec.lat, 2.0);
        $("#globeStage").scrollIntoView({ behavior: "smooth", block: "center" });
        showCountryInspector(rec);
      });
    });
  }

  function selectYear(yr) {
    selectedYear = yr;
    if (typeof yr === "number") heatmapYear = yr;
    updateAll();
  }

  function updateAll() {
    const activeYrPill = playHeadMs !== null ? new Date(playHeadMs).getUTCFullYear() : selectedYear;
    $("#yearPills").querySelectorAll(".yr-btn").forEach(b => {
      const val = b.dataset.yr === "all" || b.dataset.yr === "pre2016" ? b.dataset.yr : Number(b.dataset.yr);
      b.classList.toggle("active", val === activeYrPill);
    });

    const showToggle = typeof selectedYear === "number" && playHeadMs === null;
    $("#rangeModeToggle").style.opacity = showToggle ? "1" : "0.4";
    $("#rangeModeToggle").style.pointerEvents = showToggle ? "auto" : "none";

    const view = getFilteredData();
    const ticker = $("#playTicker");
    if (playHeadMs !== null) {
      ticker.textContent = view.scopeTitle;
      ticker.classList.add("show");
    } else {
      ticker.classList.remove("show");
    }

    globe.setState({
      visitedSet: view.visitedSet,
      newSet: view.newSet,
      flights: view.fls,
      airports: DATA.airports,
      activeAirports: view.activeAirports,
      homeMarkers: view.homes,
      overland: view.overland,
      highlightRoute,
      playHeadMs,
    });

    renderKPIs(view);
    if (playHeadMs === null) {
      renderTimelineChart();
      renderHeatmap();
      renderBars();
    }
  }

  // Chronological Play Over Time (~3.0 seconds per year so flights draw regularly!)
  const PLAY_START_MS = Date.parse("2016-01-01T00:00:00Z");
  const PLAY_END_MS = Date.parse("2026-12-31T23:59:59Z");
  const MS_PER_REAL_MS = (365.25 * 86400000) / 3100; // ~3.1 seconds per calendar year

  function stopPlay() {
    if (playRaf) {
      cancelAnimationFrame(playRaf);
      playRaf = 0;
    }
    playHeadMs = null;
    $("#btnPlayTimeline").textContent = "Play Over Time";
    $("#btnPlayTimeline").classList.remove("playing");
    globe.setState({ playHeadMs: null });
  }

  let lastUiSync = 0;
  function stepPlay(now) {
    if (!playRaf) return;
    const dt = playLastFrame ? Math.min(now - playLastFrame, 60) : 16;
    playLastFrame = now;
    playHeadMs += dt * MS_PER_REAL_MS;
    if (playHeadMs >= PLAY_END_MS) {
      playHeadMs = PLAY_END_MS;
      updateAll();
      stopPlay();
      selectedYear = "all";
      updateAll();
      return;
    }
    // Update flight arcs & counter smoothly ~12x/sec while globe renders at 60fps
    if (now - lastUiSync > 85) {
      lastUiSync = now;
      const curYr = new Date(playHeadMs).getUTCFullYear();
      selectedYear = curYr;
      updateAll();
    } else {
      globe.setState({ playHeadMs });
    }
    playRaf = requestAnimationFrame(stepPlay);
  }

  $("#btnPlayTimeline").addEventListener("click", () => {
    if (playRaf) {
      stopPlay();
      updateAll();
      return;
    }
    rangeMode = "cumulative";
    $("#btnModeSingle").classList.remove("active");
    $("#btnModeCum").classList.add("active");
    playHeadMs = PLAY_START_MS;
    playLastFrame = 0;
    lastUiSync = 0;
    $("#btnPlayTimeline").textContent = "Pause";
    $("#btnPlayTimeline").classList.add("playing");
    globe.setSpinning(true);
    syncSpinButton(true);
    playRaf = requestAnimationFrame(stepPlay);
  });

  // Year pills
  const yrBtns = [
    { v: "all", lbl: "All Time" },
    { v: "pre2016", lbl: "2005-2015" },
    ...YEARS.map(y => ({ v: y, lbl: String(y) })),
  ];
  $("#yearPills").innerHTML = yrBtns.map(b => `<button class="yr-btn" data-yr="${b.v}">${b.lbl}</button>`).join("");
  $("#yearPills").querySelectorAll(".yr-btn").forEach(b => {
    b.addEventListener("click", () => {
      stopPlay();
      const raw = b.dataset.yr;
      selectYear(raw === "all" || raw === "pre2016" ? raw : Number(raw));
    });
  });

  $("#btnModeSingle").addEventListener("click", () => {
    rangeMode = "single";
    $("#btnModeSingle").classList.add("active");
    $("#btnModeCum").classList.remove("active");
    updateAll();
  });
  $("#btnModeCum").addEventListener("click", () => {
    rangeMode = "cumulative";
    $("#btnModeCum").classList.add("active");
    $("#btnModeSingle").classList.remove("active");
    updateAll();
  });

  $("#btnSat").addEventListener("click", () => {
    globe.setMode("satellite"); $("#btnSat").classList.add("active"); $("#btnMap").classList.remove("active");
  });
  $("#btnMap").addEventListener("click", () => {
    globe.setMode("map"); $("#btnMap").classList.add("active"); $("#btnSat").classList.remove("active");
  });

  [["#btnLayerArcs", "arcs"], ["#btnLayerCountries", "countries"], ["#btnLayerHomes", "homes"]].forEach(([sel, key]) => {
    $(sel).addEventListener("click", () => {
      const next = !globe.layers[key];
      globe.setLayer(key, next);
      $(sel).classList.toggle("active", next);
    });
  });

  $("#btnSpin").addEventListener("click", () => {
    const next = !globe.spinning;
    globe.setSpinning(next);
    syncSpinButton(next);
  });

  $("#btnZoomIn").addEventListener("click", () => globe.zoom(1.24));
  $("#btnZoomOut").addEventListener("click", () => globe.zoom(1 / 1.24));
  $("#btnZoomReset").addEventListener("click", () => {
    globe.flyTo(-42, 24, 1.0);
    highlightRoute = null;
    globe.setState({ highlightRoute: null, selectedCountryId: null });
    inspector.classList.remove("open");
  });

  document.querySelectorAll("[data-region]").forEach(btn => {
    btn.addEventListener("click", () => {
      const r = REGIONS[btn.dataset.region];
      if (!r) return;
      document.querySelectorAll("[data-region]").forEach(x => x.classList.remove("active"));
      btn.classList.add("active");
      globe.flyTo(r.lon, r.lat, r.scale);
    });
  });

  document.querySelectorAll("[data-metric]").forEach(btn => {
    btn.addEventListener("click", () => {
      timelineMetric = btn.dataset.metric;
      document.querySelectorAll("[data-metric]").forEach(x => x.classList.remove("active"));
      btn.classList.add("active");
      renderTimelineChart();
    });
  });

  document.querySelectorAll("[data-barmode]").forEach(btn => {
    btn.addEventListener("click", () => {
      barMode = btn.dataset.barmode;
      document.querySelectorAll("[data-barmode]").forEach(x => x.classList.remove("active"));
      btn.classList.add("active");
      renderBars();
    });
  });

  document.querySelectorAll("[data-vfilter]").forEach(btn => {
    btn.addEventListener("click", () => {
      visitFilter = btn.dataset.vfilter;
      document.querySelectorAll("[data-vfilter]").forEach(x => x.classList.remove("active"));
      btn.classList.add("active");
      renderCountries();
    });
  });

  $("#levelFilter").addEventListener("change", ev => { advFilter = ev.target.value; renderCountries(); });
  $("#regionFilter").addEventListener("change", ev => { regionFilter = ev.target.value; renderCountries(); });
  $("#countrySearch").addEventListener("input", ev => { countryQuery = ev.target.value; renderCountries(); });

  globe.setPalette(PROFILES[currentTheme].globe);
  renderHomeRibbon();
  renderLongestAndMilestones();
  renderCountries();
  updateAll();
})();
