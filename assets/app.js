"use strict";

(async function () {
  const [dataRes, worldRes] = await Promise.all([
    fetch("assets/atlas-data.json"),
    fetch("assets/world.json"),
  ]);
  const DATA = await dataRes.json();
  const WORLD = await worldRes.json();

  const COUNTRIES_BY_ID = new Map(DATA.countries.map(c => [c.id, c]));
  const YEARLY_MAP = new Map(DATA.yearly.map(y => [y.year, y]));
  const YEARS = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];

  // Consolidated distinct home beacons with non-overlapping smart label anchors
  const DISTINCT_HOMES = [
    { short: "Utah", label: "Utah", city: "Salt Lake City & Provo, UT", span: "2015 to Jul 2018", lon: -111.82, lat: 40.67, years: [2016, 2017, 2018], dx: 0, dy: -13, align: "center" },
    { short: "San Francisco", label: "SF / Stanford", city: "San Francisco, CA", span: "2017, 2018 to 2023, Summer 2025", lon: -122.42, lat: 37.77, years: [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2025], dx: -10, dy: -4, align: "right" },
    { short: "Stanford", label: "Stanford", city: "Stanford, CA", span: "Sep 2023 to Jun 2025", lon: -122.17, lat: 37.43, years: [2023, 2024, 2025], dx: -10, dy: 11, align: "right", hideWhenWide: true },
    { short: "London", label: "London", city: "London, UK", span: "Jun to Aug 2024", lon: -0.13, lat: 51.51, years: [2024], dx: 10, dy: -6, align: "left" },
    { short: "Boston", label: "Boston", city: "Cambridge & Boston, MA", span: "Fall 2024, Sep 2025 to May 2026", lon: -71.09, lat: 42.36, years: [2024, 2025, 2026], dx: 10, dy: -9, align: "left" },
    { short: "New York", label: "NYC", city: "Brooklyn, New York", span: "May 2026 to Present", lon: -73.95, lat: 40.72, years: [2026], dx: 10, dy: 9, align: "left" },
  ];

  // ISO-2 -> world.json feature IDs (for lighting up every country touched by flights in a given year)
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

  // App state
  const params = new URLSearchParams(location.search);
  const initYrParam = params.get("year");
  let selectedYear = (initYrParam && YEARS.includes(Number(initYrParam))) ? Number(initYrParam) : "all";
  let rangeMode = "single"; // "single" | "cumulative"
  let timelineMetric = "nights"; // "nights" | "flights" | "countries"
  let heatmapYear = typeof selectedYear === "number" ? selectedYear : 2026;
  let barMode = "dests"; // "dests" | "airports" | "routes"
  let countryFilter = "all";
  let countryQuery = "";
  let playTimer = null;
  let highlightRoute = null;

  const $ = sel => document.querySelector(sel);
  const fmt = n => Number(n).toLocaleString("en-US");

  // Floating tooltip helper for charts & heatmap
  const floatTip = $("#floatTip");
  function showTip(ev, title, sub) {
    floatTip.innerHTML = `<div class="ft-title">${title}</div>${sub ? `<div class="ft-sub">${sub}</div>` : ""}`;
    floatTip.classList.add("show");
    moveTip(ev);
  }
  function moveTip(ev) {
    const pad = 14;
    let x = ev.clientX + 14;
    let y = ev.clientY - 14;
    const rect = floatTip.getBoundingClientRect();
    if (x + rect.width + pad > window.innerWidth) x = ev.clientX - rect.width - 14;
    if (y + rect.height + pad > window.innerHeight) y = window.innerHeight - rect.height - pad;
    if (y < pad) y = pad;
    floatTip.style.left = x + "px";
    floatTip.style.top = y + "px";
  }
  function hideTip() {
    floatTip.classList.remove("show");
  }

  // Globe tooltip & inspector
  const globeTip = $("#globeTooltip");
  const inspector = $("#inspectorCard");

  function openInspector(kind, title, bodyHtml, chips) {
    $("#inspKind").textContent = kind;
    $("#inspName").textContent = title;
    $("#inspBody").innerHTML = bodyHtml;
    $("#inspChips").innerHTML = (chips || []).map(c => `<span class="inspector-chip">${c}</span>`).join("");
    inspector.classList.add("open");
  }

  $("#inspClose").addEventListener("click", () => {
    inspector.classList.remove("open");
    globe.setState({ selectedCountryId: null, highlightRoute: null });
    highlightRoute = null;
  });

  // Init 3D Globe
  const globe = new CelestialGlobe($("#globeStage"), WORLD.features, {
    onSpinChange: isSpin => {
      $("#btnSpin").classList.toggle("active", isSpin);
      $("#btnSpin").textContent = isSpin ? "Pause Spin" : "Spin";
    },
    onHover: (hit, x, y) => {
      if (!hit) {
        globeTip.classList.remove("show");
        return;
      }
      let label = "";
      let sub = "";
      if (hit.kind === "home") {
        label = hit.data.city;
        sub = "Home Base · " + hit.data.span;
      } else if (hit.kind === "airport") {
        label = `${hit.data.c} · ${hit.data.city}`;
        sub = `${hit.data.yearCount} ${hit.data.yearCount === 1 ? "leg" : "legs"} in view (${hit.data.cnt} all-time)`;
      } else if (hit.kind === "country") {
        const rec = COUNTRIES_BY_ID.get(hit.data.id);
        label = rec ? rec.name : hit.data.name;
        sub = rec ? `Visited · First in ${rec.first}` : "Not yet visited";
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
        openInspector(
          "Home Base",
          hit.data.city,
          `Lived here during <strong>${hit.data.span}</strong>.`,
          ["Residence Era"]
        );
      } else if (hit.kind === "airport") {
        const ap = hit.data;
        // Find top connected airports
        const conns = new Map();
        for (const fl of DATA.flights) {
          if (fl[2] === ap.c) conns.set(fl[3], (conns.get(fl[3]) || 0) + 1);
          else if (fl[3] === ap.c) conns.set(fl[2], (conns.get(fl[2]) || 0) + 1);
        }
        const top3 = [...conns.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
          .map(([c, n]) => `${c} (${n}x)`).join(", ");
        openInspector(
          "Airport",
          `${ap.city} (${ap.c})`,
          `${ap.country}. Total recorded departures and arrivals: <strong>${ap.cnt}</strong>.` +
          (top3 ? `<br>Top connections: ${top3}.` : ""),
          [`${ap.yearCount} in View`, `${ap.cnt} All-Time`]
        );
      } else if (hit.kind === "country") {
        const rec = COUNTRIES_BY_ID.get(hit.data.id);
        globe.setState({ selectedCountryId: hit.data.id });
        if (rec) {
          const revisits = rec.other ? ` Revisit years: ${rec.other}.` : "";
          openInspector(
            "Visited Country",
            rec.name,
            `Region: <strong>${rec.region}</strong>.<br>First visited in <strong>${rec.first}</strong>.${revisits}`,
            [rec.region, rec.firstYear === 2026 ? "New in 2026" : `Since ${rec.first}`]
          );
        } else {
          openInspector(
            "Atlas Territory",
            hit.data.name,
            `Region: <strong>${hit.data.region || "World"}</strong>. Not yet visited.`,
            ["Not Yet Visited"]
          );
        }
      }
    },
  });

  // Compute filtered view for selectedYear + rangeMode
  function getFilteredData() {
    let fls = [];
    const visitedSet = new Set();
    const newSet = new Set();
    let homes = [];
    let overland = [];
    let scopeTitle = "All-Time Atlas (2005--2026)";
    let scopeSub = "";

    if (selectedYear === "all") {
      fls = DATA.flights;
      for (const c of DATA.countries) {
        visitedSet.add(c.id);
        if (c.firstYear === 2026) newSet.add(c.id);
      }
      homes = DISTINCT_HOMES;
      overland = DATA.overland;
      scopeTitle = "All-Time Travel Atlas";
      scopeSub = `${fmt(DATA.totals.flights)} flights · ${fmt(DATA.totals.miles)} mi · 132 countries`;
    } else if (selectedYear === "pre2016") {
      fls = DATA.flights.filter(f => f[1] < 2016);
      for (const c of DATA.countries) {
        if (c.firstYear < 2016) visitedSet.add(c.id);
      }
      homes = DISTINCT_HOMES.filter(h => h.short === "Utah");
      scopeTitle = "Early Flights (2005--2015)";
      scopeSub = `${fls.length} flights · ${fmt(fls.reduce((s, f) => s + f[4], 0))} mi · ${visitedSet.size} countries`;
    } else {
      const yr = Number(selectedYear);
      if (rangeMode === "cumulative") {
        fls = DATA.flights.filter(f => f[1] <= yr);
        for (const c of DATA.countries) {
          if (c.firstYear <= yr) visitedSet.add(c.id);
          if (c.firstYear === yr) newSet.add(c.id);
        }
        homes = DISTINCT_HOMES.filter(h => h.years.some(y => y <= yr));
        if (yr >= 2026) overland = DATA.overland;
        scopeTitle = `Cumulative Through ${yr}`;
        scopeSub = `${fmt(fls.length)} flights · ${visitedSet.size} countries (${newSet.size} new in ${yr})`;
      } else {
        fls = DATA.flights.filter(f => f[1] === yr);
        for (const c of DATA.countries) {
          if (c.firstYear === yr || (c.years && c.years.includes(yr))) visitedSet.add(c.id);
          if (c.firstYear === yr) newSet.add(c.id);
        }
        // Also light up every country touched by that year's flights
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
        scopeTitle = `${yr} Travel Year`;
        scopeSub = `${ys.flights} flights · ${fmt(ys.miles)} mi · ${ys.awayNights} nights away (${ys.pctAway}%)`;
      }
    }

    // Active airports with view counts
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

    if (selectedYear === "all") {
      flightsVal = fmt(t.flights);
      flightsSub = `${t.intlFlights} international · ${t.domesticFlights} domestic`;
      milesVal = fmt(t.miles);
      milesSub = `${t.earthLaps}x around Earth · ${(t.miles / 238855).toFixed(1)}x to the Moon`;
      nightsVal = fmt(t.awayNights11y);
      nightsSub = `${t.pctAway11y}% of all nights (2016--2026)`;
      countriesVal = String(t.countries);
      countriesSub = `All 50 U.S. states · ${t.nationalParks} National Parks`;
      airportsVal = String(t.airports);
      airportsSub = "Top hubs: SFO (131) · SLC (104)";
      homesVal = "6 Cities";
      homesSub = "Utah, SF, Stanford, London, Boston, NYC";
    } else if (selectedYear === "pre2016") {
      const mi = view.fls.reduce((s, f) => s + f[4], 0);
      const intl = view.fls.filter(f => f[5]).length;
      flightsVal = fmt(view.fls.length);
      flightsSub = `${intl} international · ${view.fls.length - intl} domestic`;
      milesVal = fmt(mi);
      milesSub = `${(mi / 24901).toFixed(2)}x around Earth`;
      nightsVal = "--";
      nightsSub = "Daily tracking starts in 2016";
      countriesVal = String(view.visitedSet.size);
      countriesSub = "Early childhood & 2005--2013 trips";
      airportsVal = String(view.activeAirports.length);
      airportsSub = "DEN, SLC, LHR, HND, PEK, HKG";
      homesVal = "3 States";
      homesSub = "Colorado, Maryland, Utah";
    } else {
      const yr = Number(selectedYear);
      const ys = YEARLY_MAP.get(yr);
      const mi = view.fls.reduce((s, f) => s + f[4], 0);
      const intl = view.fls.filter(f => f[5]).length;

      if (rangeMode === "cumulative") {
        const cumNights = DATA.yearly.filter(y => y.year <= yr).reduce((s, y) => s + y.awayNights, 0);
        const totNights = DATA.yearly.filter(y => y.year <= yr).reduce((s, y) => s + y.totalNights, 0);
        flightsVal = fmt(view.fls.length);
        flightsSub = `Cumulative through ${yr} (+${ys.flights} in ${yr})`;
        milesVal = fmt(mi);
        milesSub = `${(mi / 24901).toFixed(1)}x around Earth through ${yr}`;
        nightsVal = fmt(cumNights);
        nightsSub = `${((100 * cumNights) / totNights).toFixed(1)}% away since 2016`;
        countriesVal = String(ys.cumCountries);
        countriesSub = `+${ys.newCountries} first-time ${ys.newCountries === 1 ? "country" : "countries"} in ${yr}`;
        airportsVal = String(view.activeAirports.length);
        airportsSub = `Unique airports through ${yr}`;
        homesVal = ys.homeBases.length === 1 ? ys.homeBases[0] : `${ys.homeBases.length} Cities`;
        homesSub = `Home in ${yr}: ${ys.homeBases.join(", ")}`;
      } else {
        flightsVal = String(ys.flights);
        flightsSub = `${intl} international · ${ys.flights - intl} domestic`;
        milesVal = fmt(ys.miles);
        milesSub = `${(ys.miles / 24901).toFixed(2)}x around Earth`;
        nightsVal = String(ys.awayNights);
        nightsSub = `${ys.pctAway}% of ${yr} (${ys.homeNights} home)`;
        countriesVal = String(ys.countriesCount);
        countriesSub = `${ys.newCountries} first-time · ${ys.cumCountries} total`;
        airportsVal = String(ys.airports);
        airportsSub = yr === 2026 ? "49 cities across 39 airports" : `Unique airports flown in ${yr}`;
        homesVal = ys.homeBases.length === 1 ? ys.homeBases[0] : `${ys.homeBases.length} Cities`;
        homesSub = ys.homeBases.join(" & ");
      }
    }

    const cards = [
      { lbl: "Flights", val: flightsVal, sub: flightsSub, bar: "#f97343" },
      { lbl: "Miles Flown", val: milesVal, sub: milesSub, bar: "#fbbf24" },
      { lbl: "Nights Away", val: nightsVal, sub: nightsSub, bar: "#2dd4bf" },
      { lbl: "Countries", val: countriesVal, sub: countriesSub, bar: "#38bdf8" },
      { lbl: "Airports", val: airportsVal, sub: airportsSub, bar: "#a78bfa" },
      { lbl: "Home Base", val: homesVal, sub: homesSub, bar: "#f472b6" },
    ];

    $("#kpiStrip").innerHTML = cards.map(c => `
      <div class="kpi-card" style="--accent-bar:${c.bar}">
        <div class="kpi-label">${c.lbl}</div>
        <div class="kpi-val">${c.val}</div>
        <div class="kpi-sub">${c.sub}</div>
      </div>
    `).join("");
  }

  // Render Over-Time SVG Chart (2016-2026)
  function renderTimelineChart() {
    const svg = $("#timelineSvg");
    const legend = $("#chartLegendItems");
    const W = 980, H = 290;
    const padL = 52, padR = 54, padT = 34, padB = 40;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const step = plotW / DATA.yearly.length;
    const barW = Math.min(46, step * 0.56);

    let out = [];
    // Horizontal gridlines
    const gridTicks = 4;

    if (timelineMetric === "nights") {
      legend.innerHTML = `
        <span class="legend-swatch"><i class="legend-box" style="background:#f97343"></i>Nights Away (Trip)</span>
        <span class="legend-swatch"><i class="legend-box" style="background:#fbbf24"></i>Between Homes (Nomadic)</span>
        <span class="legend-swatch"><i class="legend-line" style="background:#2dd4bf"></i>Share Of Year Away (%)</span>
      `;
      const maxN = 180;
      for (let i = 0; i <= gridTicks; i++) {
        const v = Math.round((maxN / gridTicks) * i);
        const y = padT + plotH - (v / maxN) * plotH;
        out.push(`<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(164,200,240,0.1)" stroke-dasharray="${i === 0 ? '' : '3,4'}" />`);
        out.push(`<text x="${padL - 10}" y="${y + 4}" text-anchor="end" fill="#8ea5c4" font-size="11" font-family="Poppins">${v}</text>`);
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
        if (isSel) {
          out.push(`<rect x="${bx - 5}" y="${padT - 8}" width="${barW + 10}" height="${plotH + 14}" rx="8" fill="rgba(45,212,191,0.12)" stroke="rgba(45,212,191,0.45)" stroke-width="1" />`);
        }
        out.push(`<rect x="${bx}" y="${padT + plotH - tripH}" width="${barW}" height="${tripH}" rx="5" fill="${isSel ? '#ff8559' : '#f97343'}" opacity="${isSel || selectedYear === 'all' ? '0.94' : '0.58'}" />`);
        if (d.nomadNights > 0) {
          out.push(`<rect x="${bx}" y="${yTop}" width="${barW}" height="${nomadH}" rx="4" fill="#fbbf24" opacity="${isSel || selectedYear === 'all' ? '0.96' : '0.62'}" />`);
        }
        // Crisp total placed cleanly INSIDE the lower/middle bar (never collides with top line!)
        const txtY = totH >= 34 ? (padT + plotH - 12) : (yTop - 16);
        const txtFill = totH >= 34 ? "#07111f" : "#ffffff";
        out.push(`<text x="${cx}" y="${txtY}" text-anchor="middle" fill="${txtFill}" font-size="11.5" font-weight="700" font-family="Poppins">${d.awayNights}</text>`);
        out.push(`<text x="${cx}" y="${H - 12}" text-anchor="middle" fill="${isSel ? '#2dd4bf' : '#9fb4d1'}" font-size="12" font-weight="${isSel ? '700' : '500'}" font-family="Poppins">${d.year}</text>`);
        out.push(`</g>`);

        const py = padT + plotH - (d.pctAway / 48) * plotH;
        linePts.push([cx, py, d.pctAway]);
      });

      [0, 24, 48].forEach(p => {
        const y = padT + plotH - (p / 48) * plotH;
        out.push(`<text x="${W - padR + 10}" y="${y + 4}" fill="#2dd4bf" font-size="10.5" font-family="Poppins">${p}%</text>`);
      });

      const dPath = linePts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
      out.push(`<path d="${dPath}" fill="none" stroke="#2dd4bf" stroke-width="2.3" stroke-linejoin="round" opacity="0.92" pointer-events="none" />`);
      linePts.forEach(([x, y, pct]) => {
        out.push(`<circle cx="${x}" cy="${y}" r="4.0" fill="#061224" stroke="#2dd4bf" stroke-width="2.1" pointer-events="none" />`);
        out.push(`<text x="${x}" y="${y - 9}" text-anchor="middle" fill="#a7f3d0" font-size="10.5" font-weight="600" font-family="Poppins" pointer-events="none">${pct.toFixed(0)}%</text>`);
      });

    } else if (timelineMetric === "flights") {
      legend.innerHTML = `
        <span class="legend-swatch"><i class="legend-box" style="background:#38bdf8"></i>Flights Per Year</span>
        <span class="legend-swatch"><i class="legend-line" style="background:#fbbf24"></i>Miles Flown (Thousands)</span>
      `;
      const maxF = 84;
      const maxM = 115000;
      for (let i = 0; i <= gridTicks; i++) {
        const v = Math.round((maxF / gridTicks) * i);
        const y = padT + plotH - (v / maxF) * plotH;
        out.push(`<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(164,200,240,0.1)" stroke-dasharray="${i === 0 ? '' : '3,4'}" />`);
        out.push(`<text x="${padL - 10}" y="${y + 4}" text-anchor="end" fill="#8ea5c4" font-size="11" font-family="Poppins">${v}</text>`);
      }
      [0, 50, 100].forEach(k => {
        const y = padT + plotH - ((k * 1000) / maxM) * plotH;
        out.push(`<text x="${W - padR + 10}" y="${y + 4}" fill="#fbbf24" font-size="10.5" font-family="Poppins">${k}k</text>`);
      });

      const linePts = [];
      DATA.yearly.forEach((d, idx) => {
        const cx = padL + idx * step + step / 2;
        const bx = cx - barW / 2;
        const isSel = selectedYear === d.year;
        const bh = (d.flights / maxF) * plotH;
        const yTop = padT + plotH - bh;

        out.push(`<g class="tl-bar" data-year="${d.year}" style="cursor:pointer">`);
        if (isSel) {
          out.push(`<rect x="${bx - 5}" y="${padT - 8}" width="${barW + 10}" height="${plotH + 14}" rx="8" fill="rgba(56,189,248,0.12)" stroke="rgba(56,189,248,0.45)" stroke-width="1" />`);
        }
        out.push(`<rect x="${bx}" y="${yTop}" width="${barW}" height="${bh}" rx="5" fill="${isSel ? '#60cdfc' : '#38bdf8'}" opacity="${isSel || selectedYear === 'all' ? '0.92' : '0.54'}" />`);
        // Flight count anchored cleanly INSIDE bottom of cyan bar (never collides with amber miles line!)
        out.push(`<text x="${cx}" y="${padT + plotH - 12}" text-anchor="middle" fill="#041426" font-size="12" font-weight="700" font-family="Poppins">${d.flights}</text>`);
        out.push(`<text x="${cx}" y="${H - 12}" text-anchor="middle" fill="${isSel ? '#38bdf8' : '#9fb4d1'}" font-size="12" font-weight="${isSel ? '700' : '500'}" font-family="Poppins">${d.year}</text>`);
        out.push(`</g>`);

        const my = padT + plotH - (d.miles / maxM) * plotH;
        linePts.push([cx, my, Math.round(d.miles / 1000) + "k"]);
      });

      const dPath = linePts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
      out.push(`<path d="${dPath}" fill="none" stroke="#fbbf24" stroke-width="2.5" stroke-linejoin="round" pointer-events="none" />`);
      linePts.forEach(([x, y, lbl]) => {
        out.push(`<circle cx="${x}" cy="${y}" r="4.2" fill="#061224" stroke="#fbbf24" stroke-width="2.2" pointer-events="none" />`);
        out.push(`<text x="${x}" y="${y - 10}" text-anchor="middle" fill="#fde68a" font-size="10.5" font-weight="600" font-family="Poppins" pointer-events="none">${lbl}</text>`);
      });

    } else {
      legend.innerHTML = `
        <span class="legend-swatch"><i class="legend-line" style="background:#2dd4bf"></i>Cumulative Countries (7 to 132)</span>
        <span class="legend-swatch"><i class="legend-box" style="background:#f97343"></i>New Countries Added Each Year</span>
      `;
      const maxC = 148;
      for (let i = 0; i <= gridTicks; i++) {
        const v = Math.round((maxC / gridTicks) * i);
        const y = padT + plotH - (v / maxC) * plotH;
        out.push(`<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(164,200,240,0.1)" stroke-dasharray="${i === 0 ? '' : '3,4'}" />`);
        out.push(`<text x="${padL - 10}" y="${y + 4}" text-anchor="end" fill="#8ea5c4" font-size="11" font-family="Poppins">${v}</text>`);
      }

      const areaPts = [];
      DATA.yearly.forEach((d, idx) => {
        const cx = padL + idx * step + step / 2;
        const cy = padT + plotH - (d.cumCountries / maxC) * plotH;
        areaPts.push([cx, cy, d]);
      });

      const polyArea = `M${areaPts[0][0]},${padT + plotH} ` +
        areaPts.map(p => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ") +
        ` L${areaPts[areaPts.length - 1][0]},${padT + plotH} Z`;
      out.push(`<defs><linearGradient id="cGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2dd4bf" stop-opacity="0.34"/><stop offset="100%" stop-color="#2dd4bf" stop-opacity="0.02"/></linearGradient></defs>`);
      out.push(`<path d="${polyArea}" fill="url(#cGrad)" />`);
      const lineD = areaPts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
      out.push(`<path d="${lineD}" fill="none" stroke="#2dd4bf" stroke-width="2.6" />`);

      areaPts.forEach(([cx, cy, d]) => {
        const isSel = selectedYear === d.year;
        const newH = (d.newCountries / maxC) * plotH;
        out.push(`<g class="tl-bar" data-year="${d.year}" style="cursor:pointer">`);
        if (d.newCountries > 0) {
          out.push(`<rect x="${cx - 14}" y="${padT + plotH - newH}" width="28" height="${newH}" rx="4" fill="#f97343" opacity="${isSel || selectedYear === 'all' ? '0.9' : '0.45'}" />`);
          // Only show +N label when comfortably clear of the cumulative line dot above it
          const barTop = padT + plotH - newH;
          if (barTop - cy > 16) {
            out.push(`<text x="${cx}" y="${barTop - 4}" text-anchor="middle" fill="#ffad8a" font-size="10" font-weight="600" font-family="Poppins">+${d.newCountries}</text>`);
          }
        }
        out.push(`<circle cx="${cx}" cy="${cy}" r="${isSel ? 6 : 4.5}" fill="#061224" stroke="${isSel ? '#fbbf24' : '#2dd4bf'}" stroke-width="2.4" />`);
        out.push(`<text x="${cx}" y="${cy - 11}" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="600" font-family="Poppins">${d.cumCountries}</text>`);
        out.push(`<text x="${cx}" y="${H - 12}" text-anchor="middle" fill="${isSel ? '#2dd4bf' : '#9fb4d1'}" font-size="12" font-weight="${isSel ? '700' : '500'}" font-family="Poppins">${d.year}</text>`);
        out.push(`</g>`);
      });
    }

    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = out.join("");

    svg.querySelectorAll(".tl-bar").forEach(g => {
      const yr = Number(g.dataset.year);
      const d = YEARLY_MAP.get(yr);
      g.addEventListener("mouseenter", ev => {
        showTip(
          ev,
          `${yr} · ${d.homeBases.join(" / ")}`,
          `${d.awayNights} nights away (${d.pctAway}%) · ${d.flights} flights · ${fmt(d.miles)} mi · +${d.newCountries} new countries (${d.cumCountries} total)`
        );
      });
      g.addEventListener("mousemove", moveTip);
      g.addEventListener("mouseleave", hideTip);
      g.addEventListener("click", () => selectYear(selectedYear === yr ? "all" : yr));
    });
  }

  // Render Proportional Home Base Ribbon (2016-01-01 to 2026-12-31)
  function renderHomeRibbon() {
    const startMs = Date.parse("2016-01-01T00:00:00Z");
    const endMs = Date.parse("2026-12-31T00:00:00Z");
    const spanMs = endMs - startMs;

    const ribbon = $("#homesRibbon");
    const segs = [];
    for (const era of DATA.homes) {
      const s = Math.max(startMs, Date.parse(era.start + "T00:00:00Z"));
      const e = Math.min(endMs, Date.parse(era.end + "T00:00:00Z"));
      if (e <= s) continue;
      const pct = ((e - s) / spanMs) * 100;
      const days = Math.round((e - s) / 86400000) + 1;
      const ABBR = { "San Francisco": "SF", "Stanford": "Stanford", "Cambridge": "BOS", "Boston": "Boston", "New York": "NYC", "London": "LON", "Utah": "Utah" };
      const label = era.nomad ? "" : (pct > 6.4 ? era.short : (pct > 3.6 ? (ABBR[era.short] || "") : ""));
      segs.push(`
        <div class="home-seg ${era.nomad ? 'nomad' : ''}"
             style="width:${pct.toFixed(3)}%;${era.nomad ? '' : 'background:' + era.color}"
             data-era="${era.id}" data-days="${days}">
          ${label}
        </div>
      `);
    }
    ribbon.innerHTML = segs.join("");

    const eraById = new Map(DATA.homes.map(e => [e.id, e]));
    ribbon.querySelectorAll(".home-seg").forEach(el => {
      const era = eraById.get(el.dataset.era);
      const days = el.dataset.days;
      el.addEventListener("mouseenter", ev => {
        showTip(ev, era.city, `${era.chapter} · ${era.start} to ${era.end} (${fmt(days)} days)`);
      });
      el.addEventListener("mousemove", moveTip);
      el.addEventListener("mouseleave", hideTip);
      el.addEventListener("click", () => {
        globe.flyTo(era.lon, era.lat, 1.85);
        $("#globeStage").scrollIntoView({ behavior: "smooth", block: "center" });
        openInspector("Home Base Era", era.city, `${era.chapter}<br>${era.start} to ${era.end} (${fmt(days)} days).`, [era.nomad ? "Nomadic Window" : "Primary Residence"]);
      });
    });

    $("#homesScale").innerHTML = YEARS.map(y => `<span>${y}</span>`).join("");

    const legendEntries = [
      { name: "Utah", color: "#38bdf8" },
      { name: "San Francisco", color: "#f59e0b" },
      { name: "Stanford", color: "#10b981" },
      { name: "London", color: "#a78bfa" },
      { name: "Cambridge & Boston", color: "#ec4899" },
      { name: "New York", color: "#14b8a6" },
      { name: "Between Homes", color: "#c84c20", striped: true },
    ];
    $("#homesLegend").innerHTML = legendEntries.map(l => `
      <span class="legend-swatch">
        <i class="legend-box" style="${l.striped ? 'background:repeating-linear-gradient(-45deg,#c84c20,#c84c20 3px,#8d3111 3px,#8d3111 6px)' : 'background:' + l.color}"></i>
        ${l.name}
      </span>
    `).join("");
  }

  // Render 365-Day Heatmap for heatmapYear
  function renderHeatmap() {
    const arr = DATA.calendar[String(heatmapYear)];
    const ys = YEARLY_MAP.get(heatmapYear);
    if (!arr || !ys) return;

    // Year buttons inside heatmap
    $("#hmYearTabs").innerHTML = YEARS.map(y =>
      `<button class="seg-tab ${y === heatmapYear ? 'active' : ''}" data-hmyr="${y}">${y}</button>`
    ).join("");
    $("#hmYearTabs").querySelectorAll("button").forEach(b => {
      b.addEventListener("click", () => {
        heatmapYear = Number(b.dataset.hmyr);
        renderHeatmap();
      });
    });

    $("#hmStatsRow").innerHTML = `
      <span><strong>${ys.awayNights}</strong> Nights Away (${ys.pctAway}%)</span>
      <span><strong>${ys.homeNights}</strong> Nights Home</span>
      <span><strong>${ys.flights}</strong> Flights · <strong>${fmt(ys.miles)}</strong> Mi</span>
      <span>Home: <strong>${ys.homeBases.join(" & ")}</strong></span>
    `;

    const badge = $("#hmPrecisionBadge");
    if (heatmapYear === 2026) {
      badge.textContent = "Full Verified Daily Record (2026)";
      badge.className = "precision-badge";
    } else {
      badge.textContent = "Reconstructed From Flights & Residence History";
      badge.className = "precision-badge reconstructed";
    }

    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const daysInMonth = [31, (heatmapYear % 4 === 0 ? 29 : 28), 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const statusLabel = {
      H: "Home",
      A: "Away",
      N: "Between Homes",
      R: "Overnight / Red-Eye Flight",
      E: "Away (Estimated Stop)",
      B: "Booked Future Travel",
    };

    let idx = 0;
    const rowsHtml = [];
    for (let m = 0; m < 12; m++) {
      const cells = [];
      for (let d = 1; d <= 31; d++) {
        if (d > daysInMonth[m]) {
          cells.push(`<div class="hm-cell empty"></div>`);
        } else {
          const [st, pIdx, homeStr] = arr[idx];
          const place = DATA.places[pIdx];
          const dtLabel = `${months[m]} ${d}, ${heatmapYear}`;
          cells.push(`<div class="hm-cell st-${st}" data-dt="${dtLabel}" data-st="${statusLabel[st] || 'Away'}" data-pl="${place.replace(/"/g, '&quot;')}" data-hm="${homeStr}"></div>`);
          idx++;
        }
      }
      rowsHtml.push(`<div class="hm-row"><div class="hm-month-label">${months[m]}</div>${cells.join("")}</div>`);
    }
    $("#hmGrid").innerHTML = rowsHtml.join("");

    $("#hmGrid").querySelectorAll(".hm-cell:not(.empty)").forEach(cell => {
      cell.addEventListener("mouseenter", ev => {
        showTip(ev, `${cell.dataset.dt} · ${cell.dataset.st}`, `${cell.dataset.pl} (Home base: ${cell.dataset.hm})`);
      });
      cell.addEventListener("mousemove", moveTip);
      cell.addEventListener("mouseleave", hideTip);
    });
  }

  // Render Bar Charts (Destinations / Airports / Corridors)
  function renderBars() {
    const list = $("#barList");
    const sub = $("#barSub");
    let items = [];
    let unit = "";
    let teal = false;

    if (barMode === "dests") {
      if (typeof selectedYear === "number") {
        const ys = YEARLY_MAP.get(selectedYear);
        items = ys.topDests.slice(0, 10).map(d => ({ name: d.name, sub: "", val: d.nights }));
        sub.textContent = `Top overnight destinations away from home in ${selectedYear}.`;
      } else {
        items = DATA.topAllTimeDests.slice(0, 10).map(d => ({ name: d.name, sub: "", val: d.nights }));
        sub.textContent = "Most nights spent away from home across 2016--2026.";
      }
      unit = " nights";
    } else if (barMode === "airports") {
      items = DATA.topAirports.slice(0, 10).map(a => ({ name: a.city, sub: a.code, val: a.count, code: a.code }));
      sub.textContent = "Total departures and arrivals across all 486 recorded flights.";
      unit = " legs";
      teal = true;
    } else {
      items = DATA.topRoutes.map(r => ({ name: `${r.from} - ${r.to}`, sub: r.label, val: r.count, route: r }));
      sub.textContent = "Most frequently flown city pairs (click any corridor to highlight on the globe).";
      unit = " flights";
      teal = true;
    }

    const maxVal = Math.max(1, ...items.map(i => i.val));
    list.innerHTML = items.map((it, idx) => `
      <div class="bar-item" data-idx="${idx}">
        <div class="bar-name" title="${it.name}">${it.name}${it.sub ? `<small>${it.sub}</small>` : ""}</div>
        <div class="bar-track"><div class="bar-fill ${teal ? 'teal' : ''}" style="width:${(it.val / maxVal) * 100}%"></div></div>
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
    const a1 = DATA.airports[fromCode];
    const a2 = DATA.airports[toCode];
    if (!a1 || !a2) return;
    if (selectedYear !== "all") selectYear("all");
    highlightRoute = { from: fromCode, to: toCode };
    globe.setState({ highlightRoute });
    const mid = d3.geoInterpolate([a1.lon, a1.lat], [a2.lon, a2.lat])(0.5);
    globe.flyTo(mid[0], mid[1], miles > 5000 ? 1.05 : 1.45);
    $("#globeStage").scrollIntoView({ behavior: "smooth", block: "center" });
    openInspector("Flight Route", `${fromCode} to ${toCode}`, `${label}<br>Great-circle distance: <strong>${fmt(miles)} miles</strong>.`, [`${fmt(miles)} mi`]);
  }

  // Render Longest Flights & Career Milestones
  function renderLongestAndMilestones() {
    $("#longestList").innerHTML = DATA.longestRoutes.slice(0, 6).map((r, i) => `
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
    const milesTile = [
      { n: "50 / 50", l: "U.S. States Visited" },
      { n: `${t.nationalParks} / 63`, l: "U.S. National Parks" },
      { n: `${t.earthLaps}x`, l: "Earth Circumferences Flown" },
      { n: String(t.scubaDives), l: "Logged SCUBA Dives" },
    ];
    $("#milestonesGrid").innerHTML = milesTile.map(m => `
      <div class="milestone-tile">
        <div class="milestone-num">${m.n}</div>
        <div class="milestone-lbl">${m.l}</div>
      </div>
    `).join("");
  }

  // Render 8 Signature Flat-Vector Illustrated Travel Chapters
  function renderSignatureCards() {
    const chapters = [
      {
        tag: "Home Roots · 297 Nights Away",
        title: "Utah & The Wasatch",
        desc: "Home base through 2018 and the top return destination every year since, with 104 flights through SLC.",
        stat: "104 SLC Legs · 297 Away Nights",
        lon: -111.82, lat: 40.67, scale: 1.9,
        svg: `<svg viewBox="0 0 320 132" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#14325c"/><stop offset="100%" stop-color="#2c5a7e"/></linearGradient></defs><rect width="320" height="132" fill="url(#g1)"/><circle cx="258" cy="34" r="16" fill="#fbbf24" opacity="0.9"/><path d="M0 108 L55 56 L104 94 L168 38 L226 88 L272 52 L320 92 L320 132 L0 132 Z" fill="#18385c"/><path d="M168 38 L192 64 L178 62 L168 72 L156 60 L144 65 Z" fill="#e2f1ff" opacity="0.85"/><path d="M55 56 L72 74 L60 72 L52 78 L42 68 Z" fill="#e2f1ff" opacity="0.72"/><path d="M0 116 Q90 102 180 114 T320 108 L320 132 L0 132 Z" fill="#0d223c"/></svg>`
      },
      {
        tag: "5+ Years · Primary Hub",
        title: "San Francisco & Stanford",
        desc: "Five years in San Francisco plus graduate school at Stanford, making SFO the most visited airport in the log.",
        stat: "131 SFO Legs · 29 OAK Legs",
        lon: -122.42, lat: 37.77, scale: 1.9,
        svg: `<svg viewBox="0 0 320 132" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2a2346"/><stop offset="65%" stop-color="#7c3e4c"/><stop offset="100%" stop-color="#e07a52"/></linearGradient></defs><rect width="320" height="132" fill="url(#g2)"/><circle cx="160" cy="86" r="26" fill="#fde68a" opacity="0.85"/><rect x="0" y="96" width="320" height="36" fill="#102542"/><rect x="82" y="34" width="9" height="68" fill="#d94e32"/><rect x="229" y="34" width="9" height="68" fill="#d94e32"/><rect x="82" y="50" width="9" height="4" fill="#ff9e80"/><rect x="229" y="50" width="9" height="4" fill="#ff9e80"/><path d="M0 78 Q42 74 86 38 Q160 98 233 38 Q278 74 320 78" fill="none" stroke="#f05a28" stroke-width="2.6"/><rect x="0" y="88" width="320" height="5" fill="#b83b22"/></svg>`
      },
      {
        tag: "2026 Overland · 13 Countries",
        title: "Mongol Rally Across Eurasia",
        desc: "London ferry to France, Monaco, San Marino, Prague, Krakow, Lviv, Transylvania, Istanbul, Georgia, Baku, and Yerevan.",
        stat: "London to Tbilisi Overland",
        lon: 28.9, lat: 43.2, scale: 1.85,
        svg: `<svg viewBox="0 0 320 132" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#172b4d"/><stop offset="100%" stop-color="#3c5a72"/></linearGradient></defs><rect width="320" height="132" fill="url(#g3)"/><circle cx="68" cy="36" r="14" fill="#fbbf24" opacity="0.88"/><path d="M0 100 L60 72 L120 90 L190 62 L260 88 L320 70 L320 132 L0 132 Z" fill="#162d47"/><path d="M108 98 C108 72 152 72 152 98 Z" fill="#0d1e33"/><rect x="102" y="64" width="4" height="34" fill="#0d1e33"/><rect x="154" y="64" width="4" height="34" fill="#0d1e33"/><path d="M12 118 Q100 94 185 112 T310 104" fill="none" stroke="#fde68a" stroke-width="2.4" stroke-dasharray="6,5"/></svg>`
      },
      {
        tag: "2023 & 2024 Expeditions",
        title: "Silk Road & Himalayas",
        desc: "Almaty, Bishkek, Tashkent, Ashgabat, Kathmandu, Mount Everest scenic flight, and a December trek across Bhutan.",
        stat: "5 Stans + Nepal & Bhutan",
        lon: 77.5, lat: 36.0, scale: 1.65,
        svg: `<svg viewBox="0 0 320 132" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g4" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#122745"/><stop offset="100%" stop-color="#2b4d70"/></linearGradient></defs><rect width="320" height="132" fill="url(#g4)"/><path d="M0 112 L75 44 L145 92 L212 30 L282 86 L320 66 L320 132 L0 132 Z" fill="#1b3a5e"/><path d="M212 30 L236 58 L218 54 L208 66 L196 52 L185 58 Z" fill="#f3f7ff"/><path d="M75 44 L94 66 L82 64 L72 72 L60 62 Z" fill="#dbeafe" opacity="0.85"/><path d="M120 132 L120 104 Q160 76 200 104 L200 132 Z" fill="#0f766e"/><circle cx="160" cy="87" r="3" fill="#fbbf24"/></svg>`
      },
      {
        tag: "2024 & 2025 Blitzes",
        title: "West & Central Africa",
        desc: "Back-to-back multi-country routes linking Senegal, Guinea, Guinea-Bissau, Cote d'Ivoire, Ghana, Togo, Benin, Nigeria, Equatorial Guinea, Cameroon, Gabon, and Congo.",
        stat: "10 ABJ Legs · 18+ African Nations",
        lon: 4.0, lat: 6.5, scale: 1.65,
        svg: `<svg viewBox="0 0 320 132" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g5" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3b1d36"/><stop offset="62%" stop-color="#9e4228"/><stop offset="100%" stop-color="#e69138"/></linearGradient></defs><rect width="320" height="132" fill="url(#g5)"/><circle cx="160" cy="78" r="28" fill="#fde68a" opacity="0.9"/><path d="M0 102 Q100 92 200 102 T320 98 L320 132 L0 132 Z" fill="#1f172b"/><path d="M56 102 L58 68 M58 68 Q40 58 28 66 M58 68 Q76 56 90 66 M58 68 Q52 50 42 52 M58 68 Q68 48 80 54" stroke="#130f1c" stroke-width="3.2" fill="none" stroke-linecap="round"/></svg>`
      },
      {
        tag: "Nov 2026 & Dec 2023",
        title: "Caribbean & The Guianas",
        desc: "Island-hopping across St. Lucia, Barbados, St. Vincent, Grenada, St. Kitts, Antigua, Dominica, Trinidad, Suriname, and Kaieteur Falls in Guyana.",
        stat: "12 Caribbean & Guiana Stops",
        lon: -60.5, lat: 11.5, scale: 1.9,
        svg: `<svg viewBox="0 0 320 132" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g6" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0d3b52"/><stop offset="100%" stop-color="#19787d"/></linearGradient></defs><rect width="320" height="132" fill="url(#g6)"/><path d="M0 44 L125 44 L140 132 L0 132 Z" fill="#0d4a42"/><path d="M195 44 L320 44 L320 132 L180 132 Z" fill="#0d4a42"/><rect x="136" y="44" width="48" height="88" fill="#8ee3ef" opacity="0.85"/><rect x="148" y="44" width="14" height="88" fill="#ffffff" opacity="0.55"/><ellipse cx="160" cy="126" rx="54" ry="14" fill="#d8f8ff" opacity="0.5"/></svg>`
      },
      {
        tag: "2024--2026 Home Bases",
        title: "Boston, London & New York",
        desc: "Summer 2024 in London, two academic years in Cambridge and Boston, and a May 2026 move to Brooklyn.",
        stat: "79 Combined BOS / NYC Legs",
        lon: -72.5, lat: 41.5, scale: 1.85,
        svg: `<svg viewBox="0 0 320 132" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g7" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0a1930"/><stop offset="100%" stop-color="#18365c"/></linearGradient></defs><rect width="320" height="132" fill="url(#g7)"/><rect x="34" y="54" width="24" height="78" fill="#102542"/><rect x="64" y="42" width="28" height="90" fill="#163357"/><rect x="100" y="64" width="22" height="68" fill="#102542"/><polygon points="154,18 164,18 172,132 146,132" fill="#1e426e"/><rect x="158" y="6" width="2" height="14" fill="#2dd4bf"/><rect x="184" y="48" width="28" height="84" fill="#163357"/><rect x="220" y="62" width="32" height="70" fill="#102542"/><rect x="260" y="38" width="24" height="94" fill="#183963"/><g fill="#fbbf24" opacity="0.72"><rect x="70" y="52" width="4" height="4"/><rect x="80" y="52" width="4" height="4"/><rect x="70" y="64" width="4" height="4"/><rect x="192" y="58" width="4" height="4"/><rect x="202" y="70" width="4" height="4"/><rect x="268" y="48" width="4" height="4"/></g></svg>`
      },
      {
        tag: "2022 & 2025 Journeys",
        title: "Andes, Amazon & South America",
        desc: "Galapagos, Quito, Peru and the Amazon basin, La Paz, Santiago, Buenos Aires, Montevideo, Paraguay, Manaus, Rio, and Sao Paulo.",
        stat: "Every Major South American Hub",
        lon: -66.0, lat: -16.0, scale: 1.5,
        svg: `<svg viewBox="0 0 320 132" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g8" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#132c45"/><stop offset="100%" stop-color="#1e5e5e"/></linearGradient></defs><rect width="320" height="132" fill="url(#g8)"/><path d="M0 110 L65 48 L122 86 L186 28 L244 82 L320 50 L320 132 L0 132 Z" fill="#134242"/><path d="M186 28 L208 54 L190 50 L178 60 L166 48 Z" fill="#e6fffb" opacity="0.78"/><path d="M0 104 Q75 96 155 110 T320 104 L320 132 L0 132 Z" fill="#0b282b"/></svg>`
      },
    ];

    $("#cardsGrid").innerHTML = chapters.map((ch, idx) => `
      <article class="dest-card" data-cidx="${idx}">
        <div class="dest-art">${ch.svg}</div>
        <div class="dest-body">
          <div class="dest-tag">${ch.tag}</div>
          <h3 class="dest-title">${ch.title}</h3>
          <p class="dest-desc">${ch.desc}</p>
          <div class="dest-stat">${ch.stat}</div>
        </div>
      </article>
    `).join("");

    $("#cardsGrid").querySelectorAll(".dest-card").forEach((el, idx) => {
      const ch = chapters[idx];
      el.addEventListener("click", () => {
        globe.flyTo(ch.lon, ch.lat, ch.scale);
        $("#globeStage").scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }

  // Render 132 Countries Explorer
  function normalizeRegion(reg) {
    if (reg === "North America" || reg === "South America") return "Americas";
    if (reg === "Seven seas (open ocean)") return "Africa";
    return reg || "Other";
  }

  function renderCountries() {
    const q = countryQuery.trim().toLowerCase();
    const list = DATA.countries
      .filter(c => {
        if (countryFilter === "new2026" && c.firstYear !== 2026) return false;
        if (countryFilter !== "all" && countryFilter !== "new2026" && normalizeRegion(c.region) !== countryFilter) return false;
        if (q && !c.name.toLowerCase().includes(q) && !String(c.first).toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    $("#countryCountBadge").textContent = `${list.length} of 132 Shown`;
    $("#countryGrid").innerHTML = list.map(c => `
      <button class="country-chip ${c.firstYear === 2026 ? 'new26' : ''}" data-cid="${c.id}">
        <span class="country-chip-name">${c.name}</span>
        <span class="country-chip-yr">${c.first}</span>
      </button>
    `).join("");

    $("#countryGrid").querySelectorAll(".country-chip").forEach(btn => {
      btn.addEventListener("click", () => {
        const rec = COUNTRIES_BY_ID.get(btn.dataset.cid);
        if (!rec) return;
        if (selectedYear !== "all") selectYear("all");
        globe.setState({ selectedCountryId: rec.id });
        globe.flyTo(rec.lon, rec.lat, 2.05);
        $("#globeStage").scrollIntoView({ behavior: "smooth", block: "center" });
        const revisits = rec.other ? ` Also visited in ${rec.other}.` : "";
        openInspector(
          "Visited Country",
          rec.name,
          `Region: <strong>${rec.region}</strong>.<br>First visited in <strong>${rec.first}</strong>.${revisits}`,
          [rec.region, rec.firstYear === 2026 ? "New in 2026" : `Since ${rec.first}`]
        );
      });
    });
  }

  // Year selection master sync
  function selectYear(yr) {
    selectedYear = yr;
    if (typeof yr === "number") {
      heatmapYear = yr;
    }
    updateAll();
  }

  function updateAll() {
    // Update year scrubber pills
    $("#yearPills").querySelectorAll(".yr-btn").forEach(b => {
      const val = b.dataset.yr === "all" || b.dataset.yr === "pre2016" ? b.dataset.yr : Number(b.dataset.yr);
      b.classList.toggle("active", val === selectedYear);
    });

    // Show rangeMode toggle only when single numeric year selected
    $("#rangeModeToggle").style.opacity = typeof selectedYear === "number" ? "1" : "0.42";
    $("#rangeModeToggle").style.pointerEvents = typeof selectedYear === "number" ? "auto" : "none";

    const view = getFilteredData();
    $("#globeStatusTitle").textContent = view.scopeTitle;
    $("#globeStatusSub").textContent = view.scopeSub;

    globe.setState({
      visitedSet: view.visitedSet,
      newSet: view.newSet,
      flights: view.fls,
      airports: DATA.airports,
      activeAirports: view.activeAirports,
      homeMarkers: view.homes,
      overland: view.overland,
      highlightRoute,
    });

    renderKPIs(view);
    renderTimelineChart();
    renderHeatmap();
    renderBars();
  }

  // Build Year Scrubber Pills
  const yrBtns = [
    { v: "all", lbl: "All Time" },
    { v: "pre2016", lbl: "2005--2015" },
    ...YEARS.map(y => ({ v: y, lbl: String(y) })),
  ];
  $("#yearPills").innerHTML = yrBtns.map(b =>
    `<button class="yr-btn" data-yr="${b.v}">${b.lbl}</button>`
  ).join("");
  $("#yearPills").querySelectorAll(".yr-btn").forEach(b => {
    b.addEventListener("click", () => {
      stopPlay();
      const raw = b.dataset.yr;
      selectYear(raw === "all" || raw === "pre2016" ? raw : Number(raw));
    });
  });

  // Play Over Time timeline animation
  function stopPlay() {
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
      $("#btnPlayTimeline").textContent = "Play Over Time";
      $("#btnPlayTimeline").classList.remove("active-coral");
    }
  }

  $("#btnPlayTimeline").addEventListener("click", () => {
    if (playTimer) {
      stopPlay();
      return;
    }
    rangeMode = "cumulative";
    $("#btnModeSingle").classList.remove("active");
    $("#btnModeCum").classList.add("active");
    let stepIdx = 0;
    $("#btnPlayTimeline").textContent = "Pause Playback";
    $("#btnPlayTimeline").classList.add("active-coral");
    globe.setSpinning(true);
    $("#btnSpin").classList.add("active");
    $("#btnSpin").textContent = "Pause Spin";

    selectYear(YEARS[stepIdx]);
    playTimer = setInterval(() => {
      stepIdx++;
      if (stepIdx >= YEARS.length) {
        stopPlay();
        return;
      }
      selectYear(YEARS[stepIdx]);
    }, 1150);
  });

  // Single vs Cumulative toggle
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

  // Globe HUD controls
  $("#btnSat").addEventListener("click", () => {
    globe.setMode("satellite");
    $("#btnSat").classList.add("active");
    $("#btnMap").classList.remove("active");
  });
  $("#btnMap").addEventListener("click", () => {
    globe.setMode("map");
    $("#btnMap").classList.add("active");
    $("#btnSat").classList.remove("active");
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
    $("#btnSpin").classList.toggle("active", next);
    $("#btnSpin").textContent = next ? "Pause Spin" : "Spin";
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

  // Timeline metric tabs
  document.querySelectorAll("[data-metric]").forEach(btn => {
    btn.addEventListener("click", () => {
      timelineMetric = btn.dataset.metric;
      document.querySelectorAll("[data-metric]").forEach(x => x.classList.remove("active"));
      btn.classList.add("active");
      renderTimelineChart();
    });
  });

  // Bar mode tabs
  document.querySelectorAll("[data-barmode]").forEach(btn => {
    btn.addEventListener("click", () => {
      barMode = btn.dataset.barmode;
      document.querySelectorAll("[data-barmode]").forEach(x => x.classList.remove("active"));
      btn.classList.add("active");
      renderBars();
    });
  });

  // Country filter tabs & search
  document.querySelectorAll("[data-cfilter]").forEach(btn => {
    btn.addEventListener("click", () => {
      countryFilter = btn.dataset.cfilter;
      document.querySelectorAll("[data-cfilter]").forEach(x => x.classList.remove("active"));
      btn.classList.add("active");
      renderCountries();
    });
  });
  $("#countrySearch").addEventListener("input", ev => {
    countryQuery = ev.target.value;
    renderCountries();
  });

  // Copy Share Link
  $("#btnShare").addEventListener("click", async () => {
    const url = new URL(location.href);
    if (typeof selectedYear === "number") url.searchParams.set("year", String(selectedYear));
    else url.searchParams.delete("year");
    try {
      await navigator.clipboard.writeText(url.toString());
      const orig = $("#btnShare").textContent;
      $("#btnShare").textContent = "Link Copied";
      setTimeout(() => { $("#btnShare").textContent = orig; }, 1800);
    } catch {
      window.prompt("Copy this link to share:", url.toString());
    }
  });

  // Initial renders
  renderHomeRibbon();
  renderLongestAndMilestones();
  renderSignatureCards();
  renderCountries();
  updateAll();
})();
