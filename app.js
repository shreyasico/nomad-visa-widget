(function () {
  "use strict";

  const COL_RANK = { low: 1, medium: 2, high: 3 };

  const state = {
    data: [],
    filtered: [],
    search: "",
    showFavoritesOnly: false,
    nationality: "",
    hideIneligible: false,
    filters: {
      regions: [],
      salaryMin: null,
      salaryMax: null,
      durationMin: null,
      durationMax: null,
      occupations: [],
      costOfLiving: [],
    },
    sort: "name-asc",
    comparison: [],
    favorites: [],
    theme: "light",
    topPickIds: null,
  };

  const $ = (id) => document.getElementById(id);

  function debounce(fn, delay) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function init() {
    state.data = window.NOMAD_VISA_DATA || [];

    try {
      const saved = localStorage.getItem("nomad-favorites");
      if (saved) {
        const ids = JSON.parse(saved);
        const validIds = new Set(state.data.map((c) => c.id));
        state.favorites = ids.filter((id) => validIds.has(id));
      }
    } catch (e) {}

    try {
      const savedTheme = localStorage.getItem("nomad-theme");
      if (savedTheme) {
        state.theme = savedTheme;
      } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
        state.theme = "dark";
      }
    } catch (e) {}

    try {
      const savedNat = localStorage.getItem("nomad-nationality");
      if (savedNat) state.nationality = savedNat;
    } catch (e) {}

    applyTheme();
    buildFilterOptions();
    buildNationalityOptions();
    renderTopPicks();
    bindEvents();
    applyFiltersAndRender();
  }

  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
    const icon = document.querySelector(".theme-icon");
    if (icon) icon.innerHTML = state.theme === "light" ? "&#9789;" : "&#9788;";
  }

  function buildNationalityOptions() {
    const sel = $("nationality-select");
    (window.NATIONALITIES || []).forEach(function (n) {
      var opt = document.createElement("option");
      opt.value = n.id;
      opt.textContent = n.flag + "  " + n.name;
      sel.appendChild(opt);
    });
    if (state.nationality) sel.value = state.nationality;
    $("hide-ineligible-label").hidden = !state.nationality;
  }

  function checkEligibility(country, natId) {
    if (!natId) return null;
    var e = country.eligibility;
    if (!e) return "eligible";
    if (e.allowedOnly) {
      return e.allowedOnly.indexOf(natId) > -1 ? "eligible" : "not-eligible";
    }
    if (e.freeAccess && e.freeAccess.indexOf(natId) > -1) {
      return "free-access";
    }
    if (e.restricted && e.restricted.indexOf(natId) > -1) {
      return "not-eligible";
    }
    return "eligible";
  }

  function buildFilterOptions() {
    const regions = [...new Set(state.data.map((c) => c.region))].sort();
    const occupations = [
      ...new Set(state.data.flatMap((c) => c.occupations)),
    ].sort();
    const colLevels = ["low", "medium", "high"];

    const regionEl = $("filter-region");
    regions.forEach((r) => {
      const opt = document.createElement("option");
      opt.value = r;
      opt.textContent = r;
      regionEl.appendChild(opt);
    });

    const occEl = $("filter-occupation");
    occupations.forEach((o) => {
      const opt = document.createElement("option");
      opt.value = o;
      opt.textContent = capitalize(o);
      occEl.appendChild(opt);
    });

    const colEl = $("filter-col");
    colLevels.forEach((l) => {
      const opt = document.createElement("option");
      opt.value = l;
      opt.textContent = capitalize(l);
      colEl.appendChild(opt);
    });
  }

  function bindEvents() {
    $("search-input").addEventListener(
      "input",
      debounce(function () {
        state.search = this.value.trim();
        applyFiltersAndRender();
      }, 200)
    );

    $("sort-select").addEventListener("change", function () {
      state.sort = this.value;
      applyFiltersAndRender();
    });

    $("theme-toggle").addEventListener("click", function () {
      state.theme = state.theme === "light" ? "dark" : "light";
      try {
        localStorage.setItem("nomad-theme", state.theme);
      } catch (e) {}
      applyTheme();
    });

    $("favorites-filter").addEventListener("click", function () {
      state.showFavoritesOnly = !state.showFavoritesOnly;
      this.classList.toggle("active", state.showFavoritesOnly);
      const icon = this.querySelector(".favorites-icon");
      if (icon)
        icon.innerHTML = state.showFavoritesOnly ? "&#9829;" : "&#9825;";
      applyFiltersAndRender();
    });

    $("filter-toggle").addEventListener("click", function () {
      const body = $("filter-body");
      body.hidden = !body.hidden;
    });

    $("filter-clear").addEventListener("click", clearFilters);

    $("filter-region").addEventListener("change", handleFilterChange);
    $("filter-occupation").addEventListener("change", handleFilterChange);
    $("filter-col").addEventListener("change", handleFilterChange);

    const salaryHandler = debounce(handleFilterChange, 300);
    $("filter-salary-min").addEventListener("input", salaryHandler);
    $("filter-salary-max").addEventListener("input", salaryHandler);
    $("filter-duration-min").addEventListener("input", salaryHandler);
    $("filter-duration-max").addEventListener("input", salaryHandler);

    $("card-grid").addEventListener("click", handleCardClick);
    $("card-grid").addEventListener("change", handleCardChange);

    $("compare-clear").addEventListener("click", function () {
      state.comparison = [];
      applyFiltersAndRender();
    });

    $("compare-tray").addEventListener("click", function (e) {
      const removeBtn = e.target.closest("[data-remove]");
      if (removeBtn) {
        toggleComparison(removeBtn.dataset.remove);
      }
    });

    $("empty-clear").addEventListener("click", clearFilters);

    $("nationality-select").addEventListener("change", function () {
      state.nationality = this.value;
      try {
        localStorage.setItem("nomad-nationality", state.nationality);
      } catch (e) {}
      $("hide-ineligible-label").hidden = !state.nationality;
      if (!state.nationality) {
        state.hideIneligible = false;
        $("hide-ineligible").checked = false;
      }
      applyFiltersAndRender();
    });

    $("hide-ineligible").addEventListener("change", function () {
      state.hideIneligible = this.checked;
      applyFiltersAndRender();
    });
  }

  function handleFilterChange() {
    const regionVal = $("filter-region").value;
    state.filters.regions = regionVal ? [regionVal] : [];
    const occVal = $("filter-occupation").value;
    state.filters.occupations = occVal ? [occVal] : [];
    const colVal = $("filter-col").value;
    state.filters.costOfLiving = colVal ? [colVal] : [];
    state.filters.salaryMin = parseNumOrNull($("filter-salary-min").value);
    state.filters.salaryMax = parseNumOrNull($("filter-salary-max").value);
    state.filters.durationMin = parseNumOrNull($("filter-duration-min").value);
    state.filters.durationMax = parseNumOrNull($("filter-duration-max").value);
    applyFiltersAndRender();
  }

  function parseNumOrNull(val) {
    const n = parseInt(val, 10);
    return isNaN(n) ? null : n;
  }

  function clearFilters() {
    state.search = "";
    state.filters = {
      regions: [],
      salaryMin: null,
      salaryMax: null,
      durationMin: null,
      durationMax: null,
      occupations: [],
      costOfLiving: [],
    };
    $("search-input").value = "";
    $("filter-region").value = "";
    $("filter-occupation").value = "";
    $("filter-col").value = "";
    $("filter-salary-min").value = "";
    $("filter-salary-max").value = "";
    $("filter-duration-min").value = "";
    $("filter-duration-max").value = "";
    applyFiltersAndRender();
  }

  function applyFiltersAndRender() {
    let results = state.data;

    if (state.showFavoritesOnly) {
      results = results.filter((c) => state.favorites.includes(c.id));
    }

    if (state.search) {
      const q = state.search.toLowerCase();
      results = results.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.region.toLowerCase().includes(q)
      );
    }

    const f = state.filters;
    if (f.regions.length)
      results = results.filter((c) => f.regions.includes(c.region));
    if (f.salaryMin != null)
      results = results.filter((c) => c.minSalary >= f.salaryMin);
    if (f.salaryMax != null)
      results = results.filter((c) => c.minSalary <= f.salaryMax);
    if (f.durationMin != null)
      results = results.filter((c) => c.durationMonths >= f.durationMin);
    if (f.durationMax != null)
      results = results.filter((c) => c.durationMonths <= f.durationMax);
    if (f.occupations.length)
      results = results.filter((c) =>
        c.occupations.some((o) => f.occupations.includes(o))
      );
    if (f.costOfLiving.length)
      results = results.filter((c) => f.costOfLiving.includes(c.costOfLiving));

    if (state.topPickIds) {
      results = results.filter((c) => state.topPickIds.includes(c.id));
    }

    if (state.nationality && state.hideIneligible) {
      results = results.filter(function (c) {
        var status = checkEligibility(c, state.nationality);
        return status === "eligible" || status === "free-access";
      });
    }

    results = sortResults(results, state.sort);
    state.filtered = results;

    renderCards(results);
    renderResultsCount(results.length, results);
    renderCompareTray();
    $("empty-state").hidden = results.length > 0;
    $("card-grid").style.display = results.length > 0 ? "" : "none";
  }

  function sortResults(data, key) {
    const arr = [...data];
    const [field, dir] = key.split("-");
    const asc = dir === "asc" ? 1 : -1;

    arr.sort((a, b) => {
      switch (field) {
        case "name":
          return asc * a.name.localeCompare(b.name);
        case "salary":
          return asc * (a.minSalary - b.minSalary);
        case "duration":
          return asc * (a.durationMonths - b.durationMonths);
        case "col":
          return asc * (COL_RANK[a.costOfLiving] - COL_RANK[b.costOfLiving]);
        default:
          return 0;
      }
    });
    return arr;
  }

  function renderCards(countries) {
    const grid = $("card-grid");
    grid.innerHTML = countries
      .map((c) => {
        const isFav = state.favorites.includes(c.id);
        const isSelected = state.comparison.includes(c.id);
        const compareFull =
          !isSelected && state.comparison.length >= 3 ? "disabled" : "";
        const elig = checkEligibility(c, state.nationality);
        const isIneligible = elig === "not-eligible";

        const colDot = c.costOfLiving === "low" ? "dot--green" : c.costOfLiving === "medium" ? "dot--yellow" : "dot--red";

        const eligBadge = elig === "eligible" ? '<span class="card__elig card__elig--yes">Eligible</span>'
          : elig === "free-access" ? '<span class="card__elig card__elig--free">No visa needed</span>'
          : elig === "not-eligible" ? '<span class="card__elig card__elig--no">Not eligible</span>'
          : "";

        return `
        <div class="card ${isSelected ? "card--selected" : ""} ${isIneligible ? "card--ineligible" : ""}" data-id="${c.id}">
          <div class="card__header">
            <span class="card__flag">${c.flag}</span>
            <div>
              <h2 class="card__name">${c.name}</h2>
              <span class="card__region">${c.region}</span>
            </div>
            <div class="card__top">
              <button class="card__favorite ${isFav ? "card__favorite--active" : ""}"
                      data-action="favorite" data-id="${c.id}"
                      aria-label="${isFav ? "Remove from favorites" : "Add to favorites"}"
                      title="${isFav ? "Remove from favorites" : "Add to favorites"}">
                ${isFav ? "♥" : "♡"}
              </button>
            </div>
          </div>
          ${eligBadge ? '<div class="card__elig-row">' + eligBadge + '</div>' : ""}
          <div class="card__detail-row">
            <span class="card__salary">${c.minSalary === 0 ? "No minimum" : "$" + c.minSalary.toLocaleString() + "/mo"}</span>
            <span class="card__dot">·</span>
            <span>${c.duration}</span>
          </div>
          <div class="card__meta">
            <div class="card__meta-item">
              <span class="dot ${colDot}"></span>
              <span>${capitalize(c.costOfLiving)} cost</span>
            </div>
            <div class="card__meta-item">
              <span class="card__wifi">${"●".repeat(c.internetSpeed)}${"○".repeat(5 - c.internetSpeed)}</span>
              <span>Internet</span>
            </div>
          </div>
          <div class="card__tags">
            ${c.occupations.map((o) => `<span class="tag">${capitalize(o)}</span>`).join("")}
          </div>
          <p class="card__tax">${c.taxSummary}</p>
          <div class="card__actions">
            <button class="card__compare-btn ${isSelected ? "card__compare-btn--active" : ""}"
                    data-action="compare" data-id="${c.id}"
                    ${compareFull}>
              ${isSelected ? "− Remove" : "+ Compare"}
            </button>
            <a href="${c.applicationUrl}" target="_blank" rel="noopener noreferrer"
               class="card__apply">
              Apply
            </a>
          </div>
        </div>
      `;
      })
      .join("");
  }

  function renderResultsCount(count, results) {
    if (state.nationality && results) {
      var eligible = results.filter(function (c) {
        var s = checkEligibility(c, state.nationality);
        return s === "eligible" || s === "free-access";
      }).length;
      var natName = (window.NATIONALITIES || []).find(function (n) { return n.id === state.nationality; });
      $("results-count").textContent = eligible + " eligible of " + count + " " + (count === 1 ? "country" : "countries") + (natName ? " for " + natName.name + " citizens" : "");
    } else {
      $("results-count").textContent = count + " " + (count === 1 ? "country" : "countries") + " found";
    }
  }

  function renderTopPicks() {
    const data = state.data;
    if (!data.length) return;

    const lowestSalary = [...data].filter((c) => c.minSalary > 0).sort((a, b) => a.minSalary - b.minSalary)[0];
    const noMinimum = data.filter((c) => c.minSalary === 0);
    const longestStay = [...data].sort((a, b) => b.durationMonths - a.durationMonths)[0];
    const bestInternet = [...data].sort((a, b) => b.internetSpeed - a.internetSpeed)[0];
    const budgetFriendly = [...data].filter((c) => c.costOfLiving === "low").sort((a, b) => a.minSalary - b.minSalary)[0];

    const picks = [
      { label: "Easiest Entry", sub: noMinimum.length + " countries with no minimum salary", icon: "→", ids: noMinimum.map((c) => c.id) },
      { label: "Longest Stay", sub: longestStay.name + " — " + longestStay.duration, icon: "◷", ids: [longestStay.id] },
      { label: "Best Internet", sub: bestInternet.name + " — " + bestInternet.internetSpeed + "/5 speed", icon: "◉", ids: [bestInternet.id] },
      { label: "Most Affordable", sub: budgetFriendly.name + " — $" + budgetFriendly.minSalary.toLocaleString() + "/mo, low cost", icon: "◈", ids: [budgetFriendly.id] },
    ];

    $("top-picks").innerHTML = `
      <h2 class="top-picks__title">Top Picks</h2>
      <div class="top-picks__grid">
        ${picks.map((p, i) => `
          <button class="top-pick" data-pick="${i}">
            <span class="top-pick__icon">${p.icon}</span>
            <div class="top-pick__text">
              <span class="top-pick__label">${p.label}</span>
              <span class="top-pick__sub">${p.sub}</span>
            </div>
          </button>
        `).join("")}
      </div>
    `;

    $("top-picks").addEventListener("click", function (e) {
      const btn = e.target.closest("[data-pick]");
      if (!btn) return;
      const idx = parseInt(btn.dataset.pick);
      const pick = picks[idx];
      if (!pick) return;

      var buttons = $("top-picks").querySelectorAll("[data-pick]");
      var same = state.topPickIds && btn.classList.contains("top-pick--active");

      if (same) {
        state.topPickIds = null;
        btn.classList.remove("top-pick--active");
      } else {
        state.topPickIds = pick.ids;
        buttons.forEach(function (b) { b.classList.remove("top-pick--active"); });
        btn.classList.add("top-pick--active");
      }

      applyFiltersAndRender();
    });
  }

  function renderCompareTray() {
    const tray = $("compare-tray");
    const len = state.comparison.length;
    tray.hidden = len === 0;
    if (len === 0) return;

    const countries = state.comparison
      .map((id) => state.data.find((c) => c.id === id))
      .filter(Boolean);

    const best = {
      salary: Math.min(...countries.map((c) => c.minSalary)),
      duration: Math.max(...countries.map((c) => c.durationMonths)),
      cost: Math.min(...countries.map((c) => COL_RANK[c.costOfLiving])),
      internet: Math.max(...countries.map((c) => c.internetSpeed)),
    };

    const body = $("compare-tray-body");
    body.innerHTML = countries
      .map((c) => {
        const colDot = c.costOfLiving === "low" ? "dot--green" : c.costOfLiving === "medium" ? "dot--yellow" : "dot--red";
        const isBestSalary = len > 1 && c.minSalary === best.salary;
        const isBestDuration = len > 1 && c.durationMonths === best.duration;
        const isBestCost = len > 1 && COL_RANK[c.costOfLiving] === best.cost;
        const isBestNet = len > 1 && c.internetSpeed === best.internet;

        const wins = [isBestSalary && "Lowest entry", isBestDuration && "Longest stay", isBestCost && "Cheapest living", isBestNet && "Fastest internet"].filter(Boolean);

        return `
        <div class="compare-card">
          <button class="compare-card__remove" data-remove="${c.id}" aria-label="Remove ${c.name}">&times;</button>
          <div class="compare-card__flag">${c.flag}</div>
          <h3 class="compare-card__name">${c.name}</h3>
          ${wins.length ? `<div class="compare-card__wins">${wins.map((w) => `<span class="compare-card__badge">${w}</span>`).join("")}</div>` : ""}
          <div class="compare-card__rows">
            <div class="compare-card__row ${isBestSalary ? "compare-card__row--best" : ""}">
              <span class="compare-card__label">Salary</span>
              <span class="compare-card__value">${c.minSalary === 0 ? "None" : "$" + c.minSalary.toLocaleString() + "/mo"}</span>
            </div>
            <div class="compare-card__row ${isBestDuration ? "compare-card__row--best" : ""}">
              <span class="compare-card__label">Duration</span>
              <span class="compare-card__value">${c.duration}</span>
            </div>
            <div class="compare-card__row ${isBestCost ? "compare-card__row--best" : ""}">
              <span class="compare-card__label">Cost</span>
              <span class="compare-card__value"><span class="dot ${colDot}"></span> ${capitalize(c.costOfLiving)}</span>
            </div>
            <div class="compare-card__row ${isBestNet ? "compare-card__row--best" : ""}">
              <span class="compare-card__label">Internet</span>
              <span class="compare-card__value">${"●".repeat(c.internetSpeed)}${"○".repeat(5 - c.internetSpeed)}</span>
            </div>
            <div class="compare-card__row">
              <span class="compare-card__label">Tax</span>
              <span class="compare-card__value compare-card__value--small">${c.taxSummary}</span>
            </div>
          </div>
          <a href="${c.applicationUrl}" target="_blank" rel="noopener noreferrer" class="btn btn--primary btn--sm compare-card__apply">Apply</a>
        </div>
      `;
      })
      .join("");
  }

  function handleCardClick(e) {
    const favBtn = e.target.closest("[data-action='favorite']");
    if (favBtn) {
      e.preventDefault();
      toggleFavorite(favBtn.dataset.id);
      return;
    }
    const compareBtn = e.target.closest("[data-action='compare']");
    if (compareBtn) {
      e.preventDefault();
      toggleComparison(compareBtn.dataset.id);
    }
  }

  function handleCardChange() {}

  function toggleFavorite(id) {
    const idx = state.favorites.indexOf(id);
    if (idx > -1) {
      state.favorites.splice(idx, 1);
    } else {
      state.favorites.push(id);
    }
    try {
      localStorage.setItem("nomad-favorites", JSON.stringify(state.favorites));
    } catch (e) {}
    applyFiltersAndRender();
  }

  function toggleComparison(id) {
    const idx = state.comparison.indexOf(id);
    if (idx > -1) {
      state.comparison.splice(idx, 1);
    } else if (state.comparison.length < 3) {
      state.comparison.push(id);
    }
    applyFiltersAndRender();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
