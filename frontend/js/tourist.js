// ── Tourist Planner ───────────────────────────────────────────────────────

let touristMap, touristLocationMarker, touristLandmarkMarkers = [], touristRouteLayers = [];
let touristLocation = null;
let fetchedLandmarks = [];
let selectedLandmarks = new Set();

const CATEGORY_ICONS = {
  museum: "🏛️", attraction: "⭐", viewpoint: "👁️", monument: "🗿",
  gallery: "🎨", castle: "🏰", ruins: "🏚️", memorial: "🕊️",
  place_of_worship: "⛪", theatre: "🎭", park: "🌳", garden: "🌸",
  default: "📍"
};

function initTouristMap() {
  touristMap = L.map("tourist-map").setView([19.076, 72.877], 13);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap", maxZoom: 19
  }).addTo(touristMap);
  touristMap.on("click", onTouristMapClick);
}

function onTouristMapClick(e) {
  const { lat, lng } = e.latlng;
  touristLocation = { lat: parseFloat(lat.toFixed(6)), lng: parseFloat(lng.toFixed(6)) };

  if (touristLocationMarker) touristMap.removeLayer(touristLocationMarker);
  touristLocationMarker = L.marker([lat, lng], {
    icon: L.divIcon({ className:"", html:`<div style="background:#6366f1;color:#fff;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.4)">📍</div>`, iconSize:[32,32], iconAnchor:[16,16] })
  }).addTo(touristMap).bindPopup("Your Location");

  document.getElementById("tourist-location-display").textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  document.getElementById("tourist-location-display").classList.add("set");
  document.getElementById("fetch-landmarks-btn").disabled = false;
  document.getElementById("tourist-map-mode").textContent = "Location set — find attractions!";
}

document.getElementById("fetch-landmarks-btn").addEventListener("click", async () => {
  if (!touristLocation) return;
  const btn     = document.getElementById("fetch-landmarks-btn");
  const loading = document.getElementById("tourist-loading");
  btn.disabled  = true;
  loading.classList.remove("hidden");

  // Clear previous landmarks
  touristLandmarkMarkers.forEach(m => touristMap.removeLayer(m));
  touristLandmarkMarkers = [];
  selectedLandmarks.clear();

  try {
    const radius = parseInt(document.getElementById("tourist-radius").value);
    const data   = await api.getLandmarks(touristLocation.lat, touristLocation.lng, radius);
    fetchedLandmarks = data.landmarks;
    renderLandmarksList(fetchedLandmarks);
    placeLandmarkMarkers(fetchedLandmarks);
    document.getElementById("landmarks-panel").classList.remove("hidden");
    document.getElementById("lm-count").textContent = fetchedLandmarks.length;
    document.getElementById("tourist-results").classList.add("hidden");
  } catch(e) {
    alert("Could not fetch landmarks: " + e.message);
  } finally {
    btn.disabled = false;
    loading.classList.add("hidden");
  }
});

function renderLandmarksList(landmarks) {
  const list = document.getElementById("landmarks-list");
  if (!landmarks.length) {
    list.innerHTML = `<div style="color:var(--muted);text-align:center;padding:1rem">No attractions found nearby. Try a larger radius or a different location.</div>`;
    return;
  }
  list.innerHTML = landmarks.map(lm => {
    const icon = CATEGORY_ICONS[lm.category] || CATEGORY_ICONS.default;
    return `
      <div class="landmark-item" id="lm-item-${lm.id}" onclick="toggleLandmark('${lm.id}')">
        <input type="checkbox" id="lm-cb-${lm.id}" onchange="toggleLandmark('${lm.id}')"/>
        <span style="font-size:16px">${icon}</span>
        <div style="flex:1;min-width:0">
          <div class="landmark-name">${lm.name}</div>
          <div class="landmark-cat">${lm.category}</div>
        </div>
        <div class="landmark-dist">${lm.dist_km} km</div>
      </div>
    `;
  }).join("");
  updatePlanBtn();
}

function placeLandmarkMarkers(landmarks) {
  landmarks.forEach(lm => {
    const icon = CATEGORY_ICONS[lm.category] || "📍";
    const marker = L.marker([lm.lat, lm.lng], {
      icon: L.divIcon({ className:"", html:`<div style="background:#1a1d27;color:#fff;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:14px;border:2px solid #64748b;box-shadow:0 2px 6px rgba(0,0,0,0.4)">${icon}</div>`, iconSize:[30,30], iconAnchor:[15,15] })
    }).addTo(touristMap).bindPopup(`<b>${lm.name}</b><br><small>${lm.category} · ${lm.dist_km} km</small>`);
    touristLandmarkMarkers.push(marker);
  });
}

window.toggleLandmark = function(id) {
  const cb   = document.getElementById(`lm-cb-${id}`);
  const item = document.getElementById(`lm-item-${id}`);
  if (selectedLandmarks.has(id)) {
    selectedLandmarks.delete(id);
    item.classList.remove("selected");
    if (cb) cb.checked = false;
  } else {
    selectedLandmarks.add(id);
    item.classList.add("selected");
    if (cb) cb.checked = true;
  }
  updatePlanBtn();
};

function updatePlanBtn() {
  document.getElementById("plan-tourist-btn").disabled = selectedLandmarks.size < 2;
}

document.getElementById("select-all-btn").addEventListener("click", () => {
  const allSelected = selectedLandmarks.size === fetchedLandmarks.length;
  fetchedLandmarks.forEach(lm => {
    const cb   = document.getElementById(`lm-cb-${lm.id}`);
    const item = document.getElementById(`lm-item-${lm.id}`);
    if (allSelected) {
      selectedLandmarks.delete(lm.id);
      item.classList.remove("selected");
      if (cb) cb.checked = false;
    } else {
      selectedLandmarks.add(lm.id);
      item.classList.add("selected");
      if (cb) cb.checked = true;
    }
  });
  updatePlanBtn();
});

document.getElementById("plan-tourist-btn").addEventListener("click", async () => {
  const btn = document.getElementById("plan-tourist-btn");
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Planning...';

  touristRouteLayers.forEach(l => touristMap.removeLayer(l));
  touristRouteLayers = [];

  try {
    const selected = fetchedLandmarks.filter(lm => selectedLandmarks.has(lm.id));
    const payload  = {
      start_lat:   touristLocation.lat,
      start_lng:   touristLocation.lng,
      start_label: "Your Location",
      landmarks:   selected,
    };
    const data = await api.touristOptimize(payload);
    renderTouristRoute(data);
    drawTouristRoute(data.optimized.edges);
    document.getElementById("tourist-results").classList.remove("hidden");
  } catch(e) {
    alert("Route planning failed: " + e.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = "🗺️ Plan My Route";
  }
});

function renderTouristRoute(data) {
  const opt   = data.optimized;
  const stops = opt.route;
  const edges = opt.edges;

  let html = `
    <div class="algo-stat"><span class="label">Total Distance</span><span class="value orange">${opt.total_dist} km</span></div>
    <div class="algo-stat"><span class="label">2-opt Improvement</span><span class="value green">▼ ${data.improvement_pct}%</span></div>
    <div style="margin-top:12px">
  `;

  stops.forEach((stop, i) => {
    const edge = edges[i];  // edge from this stop to next
    html += `
      <div class="tourist-stop">
        <div class="t-num">${i + 1}</div>
        <div class="t-info">
          <div class="t-name">${stop}</div>
          ${edge ? `<div class="t-walk">→ ${edge.dist_km} km · ~${edge.walk_mins} min walk to next</div>` : '<div class="t-walk" style="color:var(--green)">🏁 End of tour</div>'}
        </div>
      </div>
    `;
  });

  html += `</div>`;
  document.getElementById("tourist-route-detail").innerHTML = html;
}

function drawTouristRoute(edges) {
  if (!edges || !edges.length) return;
  const layer = L.layerGroup();
  edges.forEach((edge, i) => {
    L.polyline([[edge.from_lat, edge.from_lng],[edge.to_lat, edge.to_lng]], {
      color: "#6366f1", weight: 4, opacity: 0.85,
      dashArray: i === edges.length - 1 ? "8 4" : null,
    }).addTo(layer);
    // Number marker at each stop
    L.marker([edge.from_lat, edge.from_lng], {
      icon: L.divIcon({ className:"", html:`<div style="background:#6366f1;color:#fff;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;border:2px solid white">${i+1}</div>`, iconSize:[22,22], iconAnchor:[11,11] })
    }).addTo(layer);
  });
  layer.addTo(touristMap);
  touristRouteLayers.push(layer);
}

window.initTouristMap = initTouristMap;