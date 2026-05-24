let map, warehouseMarker, stopMarkers = [], routeLayers = [];
let placingWarehouse = true;

function initMap() {
  map = L.map("map").setView([19.076, 72.877], 12);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution:"© OpenStreetMap", maxZoom:19 }).addTo(map);
  map.on("click", onMapClick);
}

function onMapClick(e) {
  const { lat, lng } = e.latlng;
  if (placingWarehouse) setWarehouse(lat, lng);
  else addStop(lat, lng);
}

function setWarehouse(lat, lng) {
  if (warehouseMarker) map.removeLayer(warehouseMarker);
  warehouseMarker = L.marker([lat, lng], { icon: L.divIcon({ className:"", html:`<div style="background:#6366f1;color:#fff;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.4)">🏭</div>`, iconSize:[32,32], iconAnchor:[16,16] }) }).addTo(map).bindPopup("Warehouse");
  window.warehouseCoords = { lat: parseFloat(lat.toFixed(6)), lng: parseFloat(lng.toFixed(6)) };
  document.getElementById("warehouse-display").textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  document.getElementById("warehouse-display").classList.add("set");
  document.getElementById("map-mode").textContent = "Mode: Add Delivery Stops";
  placingWarehouse = false;
  updateOptimizeBtn();
}

function addStop(lat, lng) {
  const idx = stopMarkers.length + 1;
  const marker = L.marker([lat, lng], { icon: L.divIcon({ className:"", html:`<div style="background:#ef4444;color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.4)">${idx}</div>`, iconSize:[28,28], iconAnchor:[14,14] }) }).addTo(map);
  stopMarkers.push({ marker, lat: parseFloat(lat.toFixed(6)), lng: parseFloat(lng.toFixed(6)), label:`Stop ${idx}` });
  updateStopsList();
  updateOptimizeBtn();
}

function removeStop(idx) {
  map.removeLayer(stopMarkers[idx].marker);
  stopMarkers.splice(idx, 1);
  stopMarkers.forEach((s,i) => { s.label=`Stop ${i+1}`; s.marker.setIcon(L.divIcon({ className:"", html:`<div style="background:#ef4444;color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.4)">${i+1}</div>`, iconSize:[28,28], iconAnchor:[14,14] })); });
  updateStopsList();
  updateOptimizeBtn();
}

function updateStopsList() {
  const list = document.getElementById("stops-list");
  document.getElementById("stop-count").textContent = stopMarkers.length;
  list.innerHTML = stopMarkers.map((s,i) => `
    <div class="stop-item">
      <span class="stop-num">${i+1}</span>
      <span style="flex:1;margin:0 8px;color:var(--muted);font-family:monospace;font-size:11px">${s.lat}, ${s.lng}</span>
      <button class="stop-remove" onclick="removeStop(${i})">✕</button>
    </div>`).join("");
}

function updateOptimizeBtn() {
  document.getElementById("optimize-btn").disabled = !(window.warehouseCoords && stopMarkers.length >= 2);
}

function drawRoute(edges, color, opacity=0.85) {
  const layer = L.layerGroup();
  edges.forEach(e => L.polyline([[e.from_lat,e.from_lng],[e.to_lat,e.to_lng]], { color, weight:4, opacity }).addTo(layer));
  layer.addTo(map);
  routeLayers.push(layer);
  return layer;
}

function clearRoutes() {
  routeLayers.forEach(l => map.removeLayer(l));
  routeLayers = [];
}

function clearAll() {
  clearRoutes();
  if (warehouseMarker) { map.removeLayer(warehouseMarker); warehouseMarker = null; }
  stopMarkers.forEach(s => map.removeLayer(s.marker));
  stopMarkers = [];
  window.warehouseCoords = null;
  placingWarehouse = true;
  document.getElementById("warehouse-display").textContent = "Not set";
  document.getElementById("warehouse-display").classList.remove("set");
  document.getElementById("map-mode").textContent = "Mode: Set Warehouse";
  document.getElementById("stops-list").innerHTML = "";
  document.getElementById("stop-count").textContent = "0";
  document.getElementById("results-panel").classList.add("hidden");
  updateOptimizeBtn();
}