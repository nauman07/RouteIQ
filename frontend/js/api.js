const API_BASE = "http://localhost:8002";

const api = {
  async optimize(payload)          { const r = await fetch(`${API_BASE}/optimize`,          { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(payload) }); if(!r.ok){const e=await r.json();throw new Error(e.detail||"Failed")} return r.json(); },
  async cvrp(payload)              { const r = await fetch(`${API_BASE}/cvrp`,               { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(payload) }); if(!r.ok){const e=await r.json();throw new Error(e.detail||"Failed")} return r.json(); },
  async getLandmarks(lat,lng,rad)  { const r = await fetch(`${API_BASE}/landmarks?lat=${lat}&lng=${lng}&radius=${rad}`); if(!r.ok) throw new Error("Landmark fetch failed"); return r.json(); },
  async touristOptimize(payload)   { const r = await fetch(`${API_BASE}/tourist/optimize`,   { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(payload) }); if(!r.ok){const e=await r.json();throw new Error(e.detail||"Failed")} return r.json(); },
  async getProblems()              { return (await fetch(`${API_BASE}/problems`)).json(); },
  async getProblem(id)             { return (await fetch(`${API_BASE}/problems/${id}`)).json(); },
  async getStats()                 { return (await fetch(`${API_BASE}/stats`)).json(); },
};