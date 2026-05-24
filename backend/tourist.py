"""
Tourist landmark discovery using Groq LLM.
Given a lat/lng, reverse-geocodes the area and asks Groq
to return famous tourist attractions with coordinates.
"""
import os
import json
import httpx
from groq import Groq

client = Groq(api_key=os.getenv("GROQ_API_KEY"))

SYSTEM_PROMPT = """You are a travel expert and geography database.
Given coordinates, return famous tourist attractions nearby as JSON.

CRITICAL: Return ONLY valid JSON. No markdown, no explanation, no code fences.

Return exactly this structure:
{
  "city": "<city name>",
  "country": "<country name>",
  "landmarks": [
    {
      "id": "lm_1",
      "name": "<landmark name>",
      "lat": <latitude as float>,
      "lng": <longitude as float>,
      "category": "<one of: museum|monument|temple|park|beach|market|palace|fort|gallery|viewpoint|attraction>",
      "description": "<one sentence description>",
      "dist_km": <approximate distance from given coordinates as float>
    }
  ]
}

Rules:
- Return 15-20 landmarks
- Coordinates must be accurate to 4 decimal places
- Only include well-known, real places
- Sort by distance from given coordinates (closest first)
- dist_km should be realistic walking/driving distance
"""


async def reverse_geocode(lat: float, lng: float) -> str:
    """Get city name from coordinates using Nominatim (OSM, free)."""
    try:
        async with httpx.AsyncClient(timeout=5.0) as client_http:
            r = await client_http.get(
                "https://nominatim.openstreetmap.org/reverse",
                params={"lat": lat, "lon": lng, "format": "json"},
                headers={"User-Agent": "RouteIQ/1.0"}
            )
            data = r.json()
            addr = data.get("address", {})
            city = (
                addr.get("city") or
                addr.get("town") or
                addr.get("village") or
                addr.get("county") or
                "this area"
            )
            country = addr.get("country", "")
            return f"{city}, {country}" if country else city
    except Exception:
        return f"coordinates {lat:.4f}, {lng:.4f}"


async def fetch_landmarks(lat: float, lng: float, radius_m: int = 5000) -> list[dict]:
    """
    Use Groq LLM to generate tourist landmarks near the given coordinates.
    Falls back to coordinate-based prompt if geocoding fails.
    """
    # Try to get city name for a better prompt
    location_name = await reverse_geocode(lat, lng)
    radius_km     = radius_m / 1000

    prompt = f"""Find famous tourist attractions near these coordinates:
Latitude: {lat}
Longitude: {lng}
Location: {location_name}
Search radius: {radius_km} km

Return 15-20 real, well-known tourist attractions within {radius_km}km of these coordinates.
Use accurate GPS coordinates for each landmark."""

    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user",   "content": prompt},
        ],
        temperature=0.2,
        max_tokens=2048,
    )

    raw = response.choices[0].message.content.strip()

    # Strip markdown fences if model slips
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
        raw = raw.strip()

    parsed = json.loads(raw)
    landmarks = parsed.get("landmarks", [])

    # Validate — ensure every landmark has required fields
    valid = []
    for i, lm in enumerate(landmarks):
        if not lm.get("name") or not lm.get("lat") or not lm.get("lng"):
            continue
        valid.append({
            "id":          lm.get("id", f"lm_{i+1}"),
            "name":        lm["name"],
            "lat":         float(lm["lat"]),
            "lng":         float(lm["lng"]),
            "category":    lm.get("category", "attraction"),
            "description": lm.get("description", ""),
            "dist_km":     round(float(lm.get("dist_km", 0)), 3),
        })

    return valid