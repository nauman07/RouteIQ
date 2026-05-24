let touristMapInitialized = false;
let fleetMapInitialized   = false;

document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById("view-" + btn.dataset.view).classList.add("active");

    const view = btn.dataset.view;

    if (view === "history") { loadHistory(); return; }

    // Give browser time to paint the view before initializing/resizing maps
    setTimeout(() => {
      if (view === "fleet") {
        if (!fleetMapInitialized) {
          initFleetMap();
          fleetMapInitialized = true;
        } else {
          fleetMap.invalidateSize(true);
        }
      }
      if (view === "tourist") {
        if (!touristMapInitialized) {
          initTouristMap();
          touristMapInitialized = true;
          // Second invalidate after full render
          setTimeout(() => touristMap.invalidateSize(true), 300);
        } else {
          touristMap.invalidateSize(true);
        }
      }
      if (view === "planner") {
        map.invalidateSize(true);
      }
    }, 150);
  });
});


// ── Delivery ──────────────────────────────────────────────────────────────

let currentResults = null;
let activeAlgo     = "two_opt";

document.getElementById("optimize-btn").addEventListener("click", async () => {
  const btn   = document.getElementById("optimize-btn");
  const errEl = document.getElementById("planner-error");
  errEl.classList.add("hidden");
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Optimizing...';
  try {
    const payload = {
      name:      document.getElementById("route-name").value.trim() || "Unnamed Route",
      warehouse: { ...window.warehouseCoords, label: "Warehouse" },
      stops:     stopMarkers.map((s,i) => ({ lat:s.lat, lng:s.lng, label:`Stop ${i+1}` })),
    };
    const data     = await api.optimize(payload);
    currentResults = data.results;
    clearRoutes();
    renderResults(data.results);
    document.getElementById("results-panel").classList.remove("hidden");
    showAlgo("two_opt");
  } catch(e) {
    errEl.textContent = e.message;
    errEl.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.innerHTML = "⚡ Optimize";
    updateOptimizeBtn();
  }
});

function renderResults(results) {
  document.getElementById("algo-tabs").innerHTML = [
    {key:"two_opt",label:"2-opt ⭐"},
    {key:"nearest_neighbour",label:"Nearest Neighbour"},
    {key:"dijkstra",label:"Dijkstra"},
    {key:"astar",label:"A*"},
  ].map(a => `<button class="algo-tab ${a.key===activeAlgo?"active":""}" onclick="showAlgo('${a.key}')">${a.label}</button>`).join("");
}

window.showAlgo = function(algoKey) {
  if (!currentResults) return;
  activeAlgo = algoKey;
  document.querySelectorAll(".algo-tab").forEach(t => {
    t.classList.toggle("active", t.textContent.includes(
      algoKey==="two_opt"?"2-opt":algoKey==="nearest_neighbour"?"Nearest":algoKey==="dijkstra"?"Dijkstra":"A*"
    ));
  });
  const r = currentResults[algoKey];
  if (!r) return;
  clearRoutes();
  if (r.edges) drawRoute(r.edges, {two_opt:"#22c55e",nearest_neighbour:"#f97316",dijkstra:"#6366f1",astar:"#ec4899"}[algoKey]||"#6366f1");
  document.getElementById("algo-detail").innerHTML = `
    ${r.description?`<div style="font-size:12px;color:var(--muted);margin-bottom:10px">${r.description}</div>`:""}
    <div class="algo-stat"><span class="label">Algorithm</span><span class="value">${r.algorithm}</span></div>
    <div class="algo-stat"><span class="label">Total Distance</span><span class="value orange">${r.total_dist} km</span></div>
    <div class="algo-stat"><span class="label">Execution Time</span><span class="value">${r.exec_time_ms} ms</span></div>
    ${r.improvement_pct?`<div class="algo-stat"><span class="label">2-opt Improvement</span><span class="value green">▼ ${r.improvement_pct}%</span></div>`:""}
    <div style="margin-top:12px;font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px">Stop Order</div>
    ${r.route.map((s,i)=>`<div class="route-stop">${i>0?'<span class="route-arrow">↓</span>':''}<span>${s}</span></div>`).join("")}
  `;
};

document.getElementById("clear-btn").addEventListener("click", () => {
  clearAll(); currentResults = null;
  document.getElementById("route-name").value = "";
  document.getElementById("planner-error").classList.add("hidden");
});


// ── History ────────────────────────────────────────────────────────────────

async function loadHistory() {
  const tbody = document.getElementById("history-body");
  tbody.innerHTML = `<tr><td colspan="6" class="empty-msg">Loading...</td></tr>`;
  try {
    const stats = await api.getStats();
    document.getElementById("h-total").textContent       = stats.total_problems ?? 0;
    document.getElementById("h-improvement").textContent = stats.avg_improvement_pct ? `${stats.avg_improvement_pct}%` : "—";
    document.getElementById("h-best").textContent        = stats.best_route ? `${stats.best_route.dist.toFixed(2)} km` : "—";
  } catch(e) { document.getElementById("h-total").textContent = "—"; }

  try {
    const problems = await api.getProblems();
    if (!problems.length) { tbody.innerHTML = `<tr><td colspan="6" class="empty-msg">No routes yet!</td></tr>`; return; }
    tbody.innerHTML = problems.map(p => `
      <tr>
        <td>${p.name||"—"}</td><td>${p.stop_count}</td>
        <td style="color:var(--orange)" id="nn-${p.id}">—</td>
        <td style="color:var(--green)"  id="opt-${p.id}">—</td>
        <td id="imp-${p.id}">—</td>
        <td style="color:var(--muted);font-size:12px">${new Date(p.created_at).toLocaleString()}</td>
      </tr>`).join("");
    problems.forEach(p => {
      api.getProblem(p.id).then(d => {
        const nn  = d.results.find(r => r.algorithm==="nearest_neighbour");
        const opt = d.results.find(r => r.algorithm==="two_opt");
        const ne  = document.getElementById(`nn-${p.id}`);
        const oe  = document.getElementById(`opt-${p.id}`);
        const ie  = document.getElementById(`imp-${p.id}`);
        if (ne && nn)   ne.textContent = `${nn.total_dist} km`;
        if (oe && opt)  oe.textContent = `${opt.total_dist} km`;
        if (ie && nn && opt && nn.total_dist > 0) {
          const imp = ((nn.total_dist - opt.total_dist) / nn.total_dist * 100).toFixed(1);
          ie.innerHTML = `<span style="color:var(--green)">▼ ${imp}%</span>`;
        }
      }).catch(()=>{});
    });
  } catch(e) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-msg" style="color:var(--red)">${e.message}</td></tr>`;
  }
}


// ── Init ──────────────────────────────────────────────────────────────────

initMap();