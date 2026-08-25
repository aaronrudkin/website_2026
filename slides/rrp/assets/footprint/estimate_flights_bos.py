#!/usr/bin/env python3
"""Economy round-trip flight CO2e from Boston (BOS), one ordinary passenger.

Method: DEFRA/DESNZ 2025 greenhouse gas conversion factors for business travel
(air), economy class, with and without radiative forcing (RF).

Distance = great-circle × 1.08 (DEFRA non-direct routing uplift) × 2 (return).
Haul class by one-way GCD (DEFRA convention adapted outside UK):
  - short-haul: < 3700 km
  - long-haul:  >= 3700 km
Very short US hops (e.g. BOS–NYC) are still labeled short-haul here; a
domestic-like sensitivity uses the higher DEFRA domestic factor.

Ordinary passenger / economy seat share; no extra baggage beyond standard
passenger+baggage allocation already embedded in DEFRA factors.
"""

from __future__ import annotations

import csv
import json
from math import asin, cos, radians, sin, sqrt
from pathlib import Path

ROOT = Path(__file__).resolve().parent

# DEFRA 2025 kg CO2e / passenger-km (economy where available)
FACTORS = {
    "short_haul": {"with_rf": 0.12576, "without_rf": 0.07435},
    "long_haul": {"with_rf": 0.11704, "without_rf": 0.06926},
    "domestic_uk": {"with_rf": 0.22928, "without_rf": 0.13552},  # sensitivity only
}

DISTANCE_UPLIFT = 1.08  # DEFRA non-direct routing
EARTH_KM = 6371.0
HAUL_SPLIT_KM = 3700.0

AIRPORTS = {
    "BOS": (42.3656, -71.0096),
    "LGA": (40.7769, -73.8740),
    "LAX": (33.9425, -118.4081),
    "MSN": (43.1399, -89.3375),
    "DTW": (42.2162, -83.3554),
    "ORD": (41.9742, -87.9073),
    "LHR": (51.4700, -0.4543),
    "YYZ": (43.6777, -79.6248),
    "IAH": (29.9902, -95.3368),
    "YVR": (49.1967, -123.1815),
    "DCA": (38.8512, -77.0402),
}

ROUTES = [
    ("NYC", "LGA", "LaGuardia (LGA)"),
    ("Los Angeles", "LAX", "Los Angeles (LAX)"),
    ("Madison, WI", "MSN", "Dane County Regional (MSN)"),
    ("Detroit, MI", "DTW", "Detroit Metro (DTW)"),
    ("Chicago", "ORD", "O'Hare (ORD)"),
    ("London, UK", "LHR", "Heathrow (LHR)"),
    ("Toronto, ON", "YYZ", "Pearson (YYZ)"),
    ("Houston, TX", "IAH", "George Bush Intercontinental (IAH)"),
    ("Vancouver, BC", "YVR", "Vancouver Intl (YVR)"),
    ("Washington, DC", "DCA", "Reagan National (DCA)"),
]


def gcd_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1 = map(radians, a)
    lat2, lon2 = map(radians, b)
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    return 2 * EARTH_KM * asin(sqrt(h))


def haul_class(one_way_gcd_km: float) -> str:
    return "long_haul" if one_way_gcd_km >= HAUL_SPLIT_KM else "short_haul"


def main() -> None:
    bos = AIRPORTS["BOS"]
    rows: list[dict] = []

    for city, code, airport_name in ROUTES:
        one_way_gcd = gcd_km(bos, AIRPORTS[code])
        haul = haul_class(one_way_gcd)
        # Round-trip passenger-km after DEFRA distance uplift
        rt_pkm = 2.0 * one_way_gcd * DISTANCE_UPLIFT
        f = FACTORS[haul]
        with_rf = rt_pkm * f["with_rf"]
        without_rf = rt_pkm * f["without_rf"]
        # Domestic-factor sensitivity (more appropriate intuition for very short hops)
        dom = rt_pkm * FACTORS["domestic_uk"]["with_rf"]

        rows.append(
            {
                "origin": "Boston (BOS)",
                "destination_city": city,
                "destination_airport": airport_name,
                "airport_code": code,
                "cabin": "economy",
                "passengers": 1,
                "trip": "round_trip",
                "one_way_gcd_km": round(one_way_gcd, 1),
                "rt_gcd_km": round(2 * one_way_gcd, 1),
                "rt_pkm_with_uplift": round(rt_pkm, 1),
                "haul_class": haul,
                "factor_with_rf_kg_per_pkm": f["with_rf"],
                "factor_without_rf_kg_per_pkm": f["without_rf"],
                "co2e_kg_with_rf": round(with_rf, 1),
                "co2e_kg_without_rf": round(without_rf, 1),
                "co2e_kg_domestic_factor_sensitivity": round(dom, 1),
                "co2e_t_with_rf": round(with_rf / 1000.0, 3),
            }
        )

    out = {
        "meta": {
            "method": "DEFRA/DESNZ 2025 air conversion factors, economy class",
            "radiative_forcing": "Primary estimate includes RF (contrails/NOx at altitude)",
            "distance_uplift": DISTANCE_UPLIFT,
            "haul_split_km_one_way_gcd": HAUL_SPLIT_KM,
            "passenger": "1 ordinary economy passenger (standard DEFRA seat allocation)",
            "source": "UK Greenhouse gas reporting: conversion factors 2025",
            "notes": [
                "DEFRA short/long-haul factors are UK-published but commonly used internationally.",
                "BOS–NYC and similar short hops may be closer to DEFRA domestic intensity; see sensitivity column.",
                "Excludes ground transport to/from airports and hotel stays.",
            ],
        },
        "rows": rows,
    }

    json_path = ROOT / "flights_bos_rt.json"
    csv_path = ROOT / "flights_bos_rt.csv"
    json_path.write_text(json.dumps(out, indent=2) + "\n")

    fields = [
        "destination_city",
        "airport_code",
        "destination_airport",
        "one_way_gcd_km",
        "rt_pkm_with_uplift",
        "haul_class",
        "co2e_kg_with_rf",
        "co2e_kg_without_rf",
        "co2e_t_with_rf",
        "co2e_kg_domestic_factor_sensitivity",
    ]
    with csv_path.open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow(r)

    print(f"{'Destination':<22} {'Airport':<6} {'Haul':<11} {'RT km*':>8} {'kg CO2e (RF)':>12} {'tonnes':>8}")
    print("-" * 72)
    for r in rows:
        print(
            f"{r['destination_city']:<22} {r['airport_code']:<6} {r['haul_class']:<11} "
            f"{r['rt_pkm_with_uplift']:8.0f} {r['co2e_kg_with_rf']:12.1f} {r['co2e_t_with_rf']:8.3f}"
        )
    print(f"\nWrote {csv_path}")
    print(f"Wrote {json_path}")
    print("* RT passenger-km after 8% DEFRA distance uplift")


if __name__ == "__main__":
    main()
