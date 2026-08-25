# Footprint estimation notes

## Idle / provisioned capacity (what it means)

Token-based estimates only charge energy while chips are doing *your* math.

In API serving, providers also keep GPUs **powered and reserved** so the next
request meets latency targets. Those machines draw substantial power while
waiting (idle or lightly loaded). Google’s Gemini serving paper calls this out
explicitly as provisioned idle and includes it in the per-prompt boundary.

- **For your OpenAI/Google/Voyage/Cohere API use:** that idle fleet exists, but
  you don’t control it; a fair share would be something like
  `(your tokens / fleet tokens) × idle_fleet_energy`. We are **not** adding
  that uplift yet. A crude industry-paper-style add-on is often ~10–25% on top
  of busy compute if you want a serving-boundary number.
- **For your H200:** idle only matters if the GPU stays on between jobs. If you
  power it for a batch and shut it off, busy-time energy is enough. If it sits
  powered 24/7 for a week of intermittent runs, add `idle_watts × hours_on`.

We are still **not** modeling idle in the script (only lower H200 throughput,
higher thinking ratios, higher PUE).

## Current operational method (v3, more conservative)
1. API models — Epoch-anchored Wh/MTok × provider efficiency × **PUE 1.3**
2. Self-hosted H200 — power × time at **reduced** tok/s; max with Epoch factors
3. Cache — 25% of LLM input at 10% energy
4. Thinking — mini **4×**, flash **6×**, gpt-5.1 **8×**, Qwen **1×**
5. CO₂e — × 254 g/kWh (ISO-NE 2024 gen+imports)
6. Water — `0.5×E_IT + 1.0×E_total` L/kWh defaults

### Wh per million tokens (IT, before PUE)

| Tier | Input | Output |
|------|------:|-------:|
| frontier | 180 | 900 |
| large | 100 | 500 |
| medium | 50 | 250 |
| small | 20 | 100 |

### H200 assumptions (v3)
- 700 W TDP × 70% util + 150 W host ≈ 640 W while busy
- LLM prefill 5k tok/s, decode 250 tok/s
- Embeddings 15k tok/s

## Ballparking training + embodied when you share a model with millions of users

You do **not** assign the full training run or the full GPU factory cost to
yourself. You assign a **usage share**.

### Training (per model you called)
```
your_training_kg = training_total_kg × (your_tokens / lifetime_tokens_served)
```
or with queries:
```
your_training_kg = training_total_kg × (your_queries / lifetime_queries)
```

Example shape (illustrative, not a claim about gpt-5.1):
- Suppose a frontier model’s final training+tuning is ~1×10⁸ kg CO₂e (100 kt)
  — order-of-magnitude fiction for scaling intuition, real numbers vary widely
  and are rarely disclosed.
- Suppose it serves ~1×10¹⁵ tokens over its production life.
- Your share of that model (e.g. ~9M tokens on gpt-5.1 in+out before thinking)
  is ~9e-9 of lifetime tokens → ~0.9 kg CO₂e of training.

If lifetime volume is 10× larger, your training slice is 10× smaller. **Heavy
API models with huge fleets → tiny per-user training amortization.** Niche or
rarely used fine-tunes → much larger share.

For open models you self-host (Qwen, local embedders): training was done by
someone else; ethically/attribution-wise people sometimes still allocate a
tiny share by the same formula, or treat it as sunk/external. LCA practice is
to amortize if you claim a full product footprint; for “my inference use”
many inventories omit it.

### Embodied hardware
```
your_embodied_kg = gpu_manufacturing_kg × (your_gpu_hours / lifetime_gpu_hours)
```

- **API:** you rent a sliver of a huge fleet. Embodied per token is usually
  small vs operational energy at scale (still non-zero; Luccioni-style LCAs
  often find embodied can rival training-phase ops for *the model builder*,
  but per *end user* it’s diluted).
- **Your H200:** not diluted by other users. If one H200 ≈ mid–high hundreds
  of kg CO₂e embodied (order-of-magnitude; depends on LCA source), and you
  use it for 50 GPU-hours out of a 5-year ~20,000 hour life, your share is
  roughly `embodied × 50/20000` ≈ 0.25% of the card — often a few kg, not
  hundreds, unless the box is dedicated only to this project (then you might
  argue a larger research-allocation share).

### Practical conservative stance for *your* project
1. Keep operational serving as the headline (what we estimate).
2. Optionally add a **small** training+embodied sensitivity band for API models
   using published training estimates × a pessimistic low lifetime volume
   (upper-bounds your share).
3. For H200, add embodied × (project GPU-hours / assumed life GPU-hours), or
   a one-time research allocation if the machine is project-dedicated.

## Reproduce
```bash
python3 assets/footprint/estimate_footprint.py
```
