// ── Fleet / CVRP map and UI ───────────────────────────────────────────────

let fleetMap, fleetWarehouseMarker, fleetStopMarkers = [], fleetRouteLayers = [];
let fleetPlacingWarehouse = true;

const TRUCK_COLORS = ["#22c55e","#6366f1","#f97316","#ec4899","#eab308","#06b6d4","#a855f7","#f43f5e","#84cc16","#fb923c"];

function initFleetMap() {
  fleetMap = L.map("fleet-map").setView([19.076, 72.877], 12);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap", maxZoom: 19
  }).addTo(fleetMap);
  fleetMap.on("click", onFleetMapClick);
}

function onFleetMapClick(e) {
  const { lat, lng } = e.latlng;
  if (fleetPlacingWarehouse) {
    setFleetWarehouse(lat, lng);
  } else {
    addFleetStop(lat, lng);
  }
}

function setFleetWarehouse(lat, lng) {
  if (fleetWarehouseMarker) fleetMap.removeLayer(fleetWarehouseMarker);
  fleetWarehouseMarker = L.marker([lat, lng], {
    icon: L.divIcon({ className:"", html:`<div style="background:#6366f1;color:#fff;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.4)">🏭</div>`, iconSize:[32,32], iconAnchor:[16,16] })
  }).addTo(fleetMap).bindPopup("Warehouse");

  window.fleetWarehouseCoords = { lat: parseFloat(lat.toFixed(6)), lng: parseFloat(lng.toFixed(6)) };
  document.getElementById("fleet-warehouse-display").textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  document.getElementById("fleet-warehouse-display").classList.add("set");
  document.getElementById("fleet-map-mode").textContent = "Mode: Add Delivery Stops";
  fleetPlacingWarehouse = false;
  updateFleetBtn();
}

function addFleetStop(lat, lng) {
  const idx = fleetStopMarkers.length + 1;
  const marker = L.marker([lat, lng], {
    icon: L.divIcon({ className:"", html:`<div style="background:#ef4444;color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.4)">${idx}</div>`, iconSize:[28,28], iconAnchor:[14,14] })
  }).addTo(fleetMap);
  fleetStopMarkers.push({ marker, lat: parseFloat(lat.toFixed(6)), lng: parseFloat(lng.toFixed(6)), label:`Stop ${idx}`, weight: 1.0 });
  updateFleetStopsList();
  updateFleetBtn();
}

function updateFleetStopsList() {
  const list = document.getElementById("fleet-stops-list");
  document.getElementById("fleet-stop-count").textContent = fleetStopMarkers.length;
  list.innerHTML = fleetStopMarkers.map((s, i) => `
    <div class="stop-item">
      <span class="stop-num">${i+1}</span>
      <span style="flex:1;margin:0 6px;font-size:11px;color:var(--muted)">${s.lat.toFixed(4)}, ${s.lng.toFixed(4)}</span>
      <input type="number" value="${s.weight}" min="0.1" step="0.5" style="width:52px;background:var(--bg);border:1px solid var(--border);color:var(--text);padding:2px 4px;border-radius:4px;font-size:11px" onchange="fleetStopMarkers[${i}].weight=parseFloat(this.value)||1" title="Weight kg"/>
      <span style="font-size:10px;color:var(--muted);margin-left:2px">kg</span>
      <button class="stop-remove" onclick="removeFleetStop(${i})">✕</button>
    </div>
  `).join("");
}

function removeFleetStop(idx) {
  fleetMap.removeLayer(fleetStopMarkers[idx].marker);
  fleetStopMarkers.splice(idx, 1);
  fleetStopMarkers.forEach((s,i) => {
    s.label = `Stop ${i+1}`;
    s.marker.setIcon(L.divIcon({ className:"", html:`<div style="background:#ef4444;color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.4)">${i+1}</div>`, iconSize:[28,28], iconAnchor:[14,14] }));
  });
  updateFleetStopsList();
  updateFleetBtn();
}

function updateFleetBtn() {
  document.getElementById("fleet-optimize-btn").disabled = !(window.fleetWarehouseCoords && fleetStopMarkers.length >= 2);
}

function drawFleetRoutes(trucks) {
  fleetRouteLayers.forEach(l => fleetMap.removeLayer(l));
  fleetRouteLayers = [];
  trucks.forEach((truck, i) => {
    if (!truck.edges || !truck.edges.length) return;
    const color = TRUCK_COLORS[i % TRUCK_COLORS.length];
    const layer = L.layerGroup();
    truck.edges.forEach(edge => {
      L.polyline([[edge.from_lat, edge.from_lng],[edge.to_lat, edge.to_lng]], { color, weight:4, opacity:0.85 }).addTo(layer);
    });
    layer.addTo(fleetMap);
    fleetRouteLayers.push(layer);
  });
}

function renderFleetResults(data) {
  document.getElementById("fleet-results").classList.remove("hidden");
  const tabs = document.getElementById("fleet-truck-tabs");
  const activeTrucks = data.trucks.filter(t => t.stops.length > 0);

  tabs.innerHTML = activeTrucks.map((t, i) =>
    `<button class="algo-tab ${i===0?"active":""}" style="border-color:${TRUCK_COLORS[t.truck_id-1]};${i===0?`background:${TRUCK_COLORS[t.truck_id-1]};color:#fff`:''}" onclick="showTruck(${t.truck_id})" id="truck-tab-${t.truck_id}">Truck ${t.truck_id}</button>`
  ).join("");

  document.getElementById("fleet-summary").innerHTML = `
    <div class="algo-stat"><span class="label">Total Fleet Distance</span><span class="value orange">${data.total_distance} km</span></div>
    <div class="algo-stat"><span class="label">Trucks Used</span><span class="value">${data.num_trucks_used}</span></div>
  `;

  window.fleetData = data;
  if (activeTrucks.length) showTruck(activeTrucks[0].truck_id);
}

window.showTruck = function(truckId) {
  const truck = window.fleetData.trucks.find(t => t.truck_id === truckId);
  if (!truck) return;
  const color = TRUCK_COLORS[truckId - 1];
  const loadPct = truck.load_pct;
  const barClass = loadPct > 90 ? "full" : loadPct > 70 ? "warn" : "";

  document.getElementById("fleet-detail").innerHTML = `
    <div class="algo-stat"><span class="label">Stops</span><span class="value">${truck.stops.length}</span></div>
    <div class="algo-stat"><span class="label">Distance</span><span class="value orange">${truck.distance} km</span></div>
    <div class="algo-stat"><span class="label">Load</span><span class="value">${truck.load} kg (${truck.load_pct}%)</span></div>
    <div class="load-bar-wrap"><div class="load-bar ${barClass}" style="width:${Math.min(truck.load_pct,100)}%"></div></div>
    <div style="margin-top:10px;font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px">Route</div>
    ${truck.route.map((s,i) => `<div class="route-stop">${i>0?'<span class="route-arrow">↓</span>':''}<span>${s}</span></div>`).join("")}
  `;
};

document.getElementById("fleet-optimize-btn").addEventListener("click", async () => {
  const btn   = document.getElementById("fleet-optimize-btn");
  const errEl = document.getElementById("fleet-error");
  errEl.classList.add("hidden");

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Dispatching...';

  try {
    const payload = {
      name:           "Fleet Route",
      warehouse:      { ...window.fleetWarehouseCoords, label: "Warehouse" },
      stops:          fleetStopMarkers.map((s,i) => ({ lat:s.lat, lng:s.lng, label:`Stop ${i+1}`, weight:s.weight })),
      num_trucks:     parseInt(document.getElementById("num-trucks").value) || 2,
      truck_capacity: parseFloat(document.getElementById("truck-capacity").value) || 50,
    };
    const data = await api.cvrp(payload);
    drawFleetRoutes(data.trucks);
    renderFleetResults(data);
  } catch(e) {
    errEl.textContent = e.message;
    errEl.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.innerHTML = "🚛 Dispatch Fleet";
    updateFleetBtn();
  }
});

document.getElementById("fleet-clear-btn").addEventListener("click", () => {
  fleetRouteLayers.forEach(l => fleetMap.removeLayer(l));
  fleetRouteLayers = [];
  if (fleetWarehouseMarker) { fleetMap.removeLayer(fleetWarehouseMarker); fleetWarehouseMarker = null; }
  fleetStopMarkers.forEach(s => fleetMap.removeLayer(s.marker));
  fleetStopMarkers = [];
  window.fleetWarehouseCoords = null;
  fleetPlacingWarehouse = true;
  document.getElementById("fleet-warehouse-display").textContent = "Not set";
  document.getElementById("fleet-warehouse-display").classList.remove("set");
  document.getElementById("fleet-map-mode").textContent = "Mode: Set Warehouse";
  document.getElementById("fleet-stops-list").innerHTML = "";
  document.getElementById("fleet-stop-count").textContent = "0";
  document.getElementById("fleet-results").classList.add("hidden");
  updateFleetBtn();
});

window.initFleetMap = initFleetMap;