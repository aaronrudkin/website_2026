#!/usr/bin/env python3
"""Operational AI inference footprint estimator (energy, CO2e, water).

Primary calibration: Epoch AI / OpenAI-order Wh-per-million-token factors
(see NOTES.md). The earlier emissions.dev tier table is retained as a
'optimistic_api' sensitivity — those medium/small rows were ~20× too low
vs Epoch short-query back-solves.

Self-hosted H200 uses a simple power/throughput bottom-up, then takes the
max with the token-factor estimate (research batching is efficient, but not
emissions.dev-medium efficient).
"""

from __future__ import annotations

import csv
import json
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent

# Wh per *million* tokens (IT energy, before PUE / provider multiplier).
# Anchored to Epoch AI GPT-4o short/medium query back-solves (~110–200 in,
# ~540–990 out Wh/MTok) and scaled by model class.
EPOCH_WH_PER_MTOK = {
    "frontier": {"in": 180.0, "out": 900.0},  # gpt-5.1-class
    "large": {"in": 100.0, "out": 500.0},
    "medium": {"in": 50.0, "out": 250.0},  # flash / mini / ~3B-active MoE
    "small": {"in": 20.0, "out": 100.0},  # small API embedders
}

# Previous emissions.dev-style Wh per 1k tokens → Wh/MTok (= ×1000)
# Kept only for sensitivity comparison.
EMISSIONSDEV_WH_PER_MTOK = {
    "frontier": {"in": 50.0, "out": 250.0},
    "large": {"in": 20.0, "out": 100.0},
    "medium": {"in": 5.0, "out": 25.0},
    "small": {"in": 1.0, "out": 5.0},
}

# Neutral: no provider-specific efficiency discount/penalty.
PROVIDER_EFFICIENCY = {
    "google": 1.0,
    "openai": 1.0,
    "anthropic": 1.0,
    "voyage": 1.0,
    "cohere": 1.0,
    "mistral": 1.0,
    "self_hosted": 1.0,
}

CACHE_ENERGY_FRACTION = 0.10

# H200 bottom-up defaults (conservative research batching: lower tok/s → more energy)
H200 = {
    "tdp_w": 700.0,
    "util": 0.70,  # sustained power fraction while busy
    "host_w": 150.0,  # CPU/DRAM/NIC share while GPU busy
    "llm_prefill_tok_s": 5000.0,  # was 8000; lower throughput → more GPU-hours
    "llm_decode_tok_s": 250.0,  # was 400
    "embed_tok_s": 15000.0,  # was 25000
}


def load_inputs() -> dict:
    with (ROOT / "inputs.yaml").open() as f:
        return yaml.safe_load(f)


def token_factor_energy_wh(
    tokens_in: int,
    tokens_out: int,
    *,
    tier: str,
    thinking_ratio: float,
    cache_hit_rate: float,
    provider: str,
    pue: float,
    table: dict,
    apply_provider_mult: bool = True,
) -> dict[str, float]:
    rates = table[tier]
    cached = tokens_in * cache_hit_rate
    uncached = tokens_in - cached
    in_wh = (uncached / 1e6) * rates["in"] + (cached / 1e6) * rates["in"] * CACHE_ENERGY_FRACTION
    out_wh = (tokens_out * thinking_ratio / 1e6) * rates["out"]
    mult = PROVIDER_EFFICIENCY[provider] if apply_provider_mult else 1.0
    it_wh = (in_wh + out_wh) * mult
    return {
        "input_wh": in_wh,
        "output_wh": out_wh,
        "it_wh": it_wh,
        "total_wh": it_wh * pue,
        "tokens_cached": cached,
        "effective_out_tokens": tokens_out * thinking_ratio,
    }


def h200_llm_energy_wh(
    tokens_in: int,
    tokens_out: int,
    *,
    thinking_ratio: float,
    cache_hit_rate: float,
    pue: float,
) -> dict[str, float]:
    """Bottom-up: time = tokens/throughput; energy = power × time."""
    power_w = H200["tdp_w"] * H200["util"] + H200["host_w"]
    cached = tokens_in * cache_hit_rate
    uncached = tokens_in - cached
    # Cached prefix: assume ~10% of prefill time/energy
    prefill_tokens_effective = uncached + cached * CACHE_ENERGY_FRACTION
    t_prefill_s = prefill_tokens_effective / H200["llm_prefill_tok_s"]
    t_decode_s = (tokens_out * thinking_ratio) / H200["llm_decode_tok_s"]
    it_wh = power_w * (t_prefill_s + t_decode_s) / 3600.0
    in_wh = power_w * t_prefill_s / 3600.0
    out_wh = power_w * t_decode_s / 3600.0
    return {
        "input_wh": in_wh,
        "output_wh": out_wh,
        "it_wh": it_wh,
        "total_wh": it_wh * pue,
        "tokens_cached": cached,
        "effective_out_tokens": tokens_out * thinking_ratio,
        "method": "h200_bottom_up",
        "busy_hours": (t_prefill_s + t_decode_s) / 3600.0,
    }


def h200_embed_energy_wh(tokens_in: int, *, pue: float) -> dict[str, float]:
    power_w = H200["tdp_w"] * H200["util"] + H200["host_w"]
    t_s = tokens_in / H200["embed_tok_s"]
    it_wh = power_w * t_s / 3600.0
    return {
        "input_wh": it_wh,
        "output_wh": 0.0,
        "it_wh": it_wh,
        "total_wh": it_wh * pue,
        "method": "h200_bottom_up",
        "busy_hours": t_s / 3600.0,
    }


def water_liters(total_wh: float, it_wh: float, *, wue_site: float, ewif: float) -> float:
    e_total_kwh = total_wh / 1000.0
    e_it_kwh = it_wh / 1000.0
    return wue_site * e_it_kwh + ewif * e_total_kwh


def finalize_row(
    *,
    kind: str,
    model: str,
    hosting: str,
    provider: str,
    tokens_in: int,
    tokens_out: int,
    energy: dict[str, float],
    grid_g: float,
    wue_site: float,
    ewif: float,
    extra: dict | None = None,
) -> dict:
    total_wh = energy["total_wh"]
    it_wh = energy["it_wh"]
    kwh = total_wh / 1000.0
    co2e_kg = kwh * grid_g / 1000.0
    water_l = water_liters(total_wh, it_wh, wue_site=wue_site, ewif=ewif)
    row = {
        "kind": kind,
        "model": model,
        "hosting": hosting,
        "provider": provider,
        "tokens_in": tokens_in,
        "tokens_out": tokens_out,
        "energy_kwh": round(kwh, 4),
        "co2e_kg": round(co2e_kg, 4),
        "water_l": round(water_l, 3),
        "input_wh": round(energy["input_wh"], 2),
        "output_wh": round(energy.get("output_wh", 0.0), 2),
        "method": energy.get("method", "epoch_token_factors"),
    }
    if extra:
        row.update(extra)
    return row


def main() -> None:
    cfg = load_inputs()
    meta = cfg["meta"]
    assumptions = cfg["assumptions"]
    pue = float(meta["pue"])
    grid_g = float(meta["grid_intensity_g_per_kwh"])
    wue_site = float(meta["wue_site_l_per_kwh_it"])
    ewif = float(meta["ewif_l_per_kwh"])
    cache_hit = float(assumptions["prompt_cache_hit_rate"])

    rows: list[dict] = []
    sensitivity_old: list[dict] = []

    for w in cfg["llm_workloads"]:
        if w["hosting"] == "self_hosted_h200":
            energy = h200_llm_energy_wh(
                w["tokens_in"],
                w["tokens_out"],
                thinking_ratio=float(w["thinking_ratio"]),
                cache_hit_rate=cache_hit,
                pue=pue,
            )
            # Also compute Epoch factor for reference; use max (conservative)
            factor = token_factor_energy_wh(
                w["tokens_in"],
                w["tokens_out"],
                tier=w["tier"],
                thinking_ratio=float(w["thinking_ratio"]),
                cache_hit_rate=cache_hit,
                provider="openai",
                pue=pue,
                table=EPOCH_WH_PER_MTOK,
                apply_provider_mult=False,
            )
            if factor["total_wh"] > energy["total_wh"]:
                energy = {**factor, "method": "epoch_token_factors_gt_h200"}
        else:
            energy = token_factor_energy_wh(
                w["tokens_in"],
                w["tokens_out"],
                tier=w["tier"],
                thinking_ratio=float(w["thinking_ratio"]),
                cache_hit_rate=cache_hit,
                provider=w["provider"],
                pue=pue,
                table=EPOCH_WH_PER_MTOK,
            )
            energy["method"] = "epoch_token_factors"

        old = token_factor_energy_wh(
            w["tokens_in"],
            w["tokens_out"],
            tier=w["tier"],
            thinking_ratio=float(w["thinking_ratio"]),
            cache_hit_rate=cache_hit,
            provider=w["provider"] if w["hosting"] != "self_hosted_h200" else "self_hosted",
            pue=pue,
            table=EMISSIONSDEV_WH_PER_MTOK,
            apply_provider_mult=(w["hosting"] != "self_hosted_h200"),
        )
        if w["hosting"] == "self_hosted_h200":
            old = token_factor_energy_wh(
                w["tokens_in"],
                w["tokens_out"],
                tier=w["tier"],
                thinking_ratio=float(w["thinking_ratio"]),
                cache_hit_rate=cache_hit,
                provider="openai",
                pue=pue,
                table=EMISSIONSDEV_WH_PER_MTOK,
                apply_provider_mult=False,
            )
            old["it_wh"] *= 1.5
            old["total_wh"] = old["it_wh"] * pue

        rows.append(
            finalize_row(
                kind="llm",
                model=w["model"],
                hosting=w["hosting"],
                provider=w["provider"],
                tokens_in=w["tokens_in"],
                tokens_out=w["tokens_out"],
                energy=energy,
                grid_g=grid_g,
                wue_site=wue_site,
                ewif=ewif,
                extra={
                    "tier": w["tier"],
                    "thinking_ratio": w["thinking_ratio"],
                    "tokens_cached": int(energy["tokens_cached"]),
                    "effective_out_tokens": int(energy["effective_out_tokens"]),
                },
            )
        )
        sensitivity_old.append(
            {
                "model": w["model"],
                "old_energy_kwh": round(old["total_wh"] / 1000.0, 4),
                "new_energy_kwh": round(energy["total_wh"] / 1000.0, 4),
                "ratio": round(energy["total_wh"] / max(old["total_wh"], 1e-12), 2),
            }
        )

    emb = cfg["embedding_workloads"]
    tokens_in = int(emb["tokens_in_per_model"])
    for m in emb["models"]:
        if m["hosting"] == "self_hosted_h200":
            energy = h200_embed_energy_wh(tokens_in, pue=pue)
            factor = token_factor_energy_wh(
                tokens_in,
                0,
                tier=m["embed_tier"],
                thinking_ratio=1.0,
                cache_hit_rate=0.0,
                provider="openai",
                pue=pue,
                table=EPOCH_WH_PER_MTOK,
                apply_provider_mult=False,
            )
            if factor["total_wh"] > energy["total_wh"]:
                energy = {**factor, "method": "epoch_token_factors_gt_h200"}
        else:
            energy = token_factor_energy_wh(
                tokens_in,
                0,
                tier=m["embed_tier"],
                thinking_ratio=1.0,
                cache_hit_rate=0.0,
                provider=m["provider"],
                pue=pue,
                table=EPOCH_WH_PER_MTOK,
            )
            energy["method"] = "epoch_token_factors"

        old = token_factor_energy_wh(
            tokens_in,
            0,
            tier=m["embed_tier"],
            thinking_ratio=1.0,
            cache_hit_rate=0.0,
            provider=m["provider"] if m["hosting"] != "self_hosted_h200" else "openai",
            pue=pue,
            table=EMISSIONSDEV_WH_PER_MTOK,
            apply_provider_mult=(m["hosting"] != "self_hosted_h200"),
        )
        if m["hosting"] == "self_hosted_h200":
            old["it_wh"] *= 1.5
            old["total_wh"] = old["it_wh"] * pue

        rows.append(
            finalize_row(
                kind="embedding",
                model=m["model"],
                hosting=m["hosting"],
                provider=m["provider"],
                tokens_in=tokens_in,
                tokens_out=0,
                energy=energy,
                grid_g=grid_g,
                wue_site=wue_site,
                ewif=ewif,
                extra={"tier": m["embed_tier"], "thinking_ratio": 1, "tokens_cached": 0},
            )
        )
        sensitivity_old.append(
            {
                "model": m["model"],
                "old_energy_kwh": round(old["total_wh"] / 1000.0, 4),
                "new_energy_kwh": round(energy["total_wh"] / 1000.0, 4),
                "ratio": round(energy["total_wh"] / max(old["total_wh"], 1e-12), 2),
            }
        )

    def sum_field(kind: str | None, field: str) -> float:
        return sum(r[field] for r in rows if kind is None or r["kind"] == kind)

    totals = {
        "energy_kwh": round(sum_field(None, "energy_kwh"), 4),
        "co2e_kg": round(sum_field(None, "co2e_kg"), 4),
        "water_l": round(sum_field(None, "water_l"), 3),
        "llm_energy_kwh": round(sum_field("llm", "energy_kwh"), 4),
        "llm_co2e_kg": round(sum_field("llm", "co2e_kg"), 4),
        "llm_water_l": round(sum_field("llm", "water_l"), 3),
        "embedding_energy_kwh": round(sum_field("embedding", "energy_kwh"), 4),
        "embedding_co2e_kg": round(sum_field("embedding", "co2e_kg"), 4),
        "embedding_water_l": round(sum_field("embedding", "water_l"), 3),
        "previous_optimistic_total_kwh": round(
            sum(s["old_energy_kwh"] for s in sensitivity_old), 4
        ),
        "revision_ratio_vs_previous": round(
            sum(s["new_energy_kwh"] for s in sensitivity_old)
            / max(sum(s["old_energy_kwh"] for s in sensitivity_old), 1e-12),
            2,
        ),
    }

    out = {
        "meta": {
            "location": meta["location"],
            "grid_intensity_g_per_kwh": grid_g,
            "pue": pue,
            "wue_site_l_per_kwh_it": wue_site,
            "ewif_l_per_kwh": ewif,
            "cache_hit_rate": cache_hit,
            "calibration": "epoch_wh_per_mtok + H200 bottom-up for self-hosted",
            "epoch_wh_per_mtok": EPOCH_WH_PER_MTOK,
            "h200": H200,
            "scope": meta["scope"],
        },
        "rows": rows,
        "sensitivity_vs_previous_emissionsdev_factors": sensitivity_old,
        "totals": totals,
    }

    (ROOT / "results.json").write_text(json.dumps(out, indent=2) + "\n")
    fieldnames = [
        "kind",
        "model",
        "hosting",
        "provider",
        "tier",
        "method",
        "thinking_ratio",
        "tokens_in",
        "tokens_out",
        "tokens_cached",
        "effective_out_tokens",
        "energy_kwh",
        "co2e_kg",
        "water_l",
        "input_wh",
        "output_wh",
    ]
    with (ROOT / "results.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        for r in rows:
            writer.writerow(r)

    print(json.dumps(totals, indent=2))
    print("\nPer model (kWh):")
    for r in rows:
        print(f"  {r['model']:<40} {r['energy_kwh']:8.2f}  [{r['method']}]")


if __name__ == "__main__":
    main()
