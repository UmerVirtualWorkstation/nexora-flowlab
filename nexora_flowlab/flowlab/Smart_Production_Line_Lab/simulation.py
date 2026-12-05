"""Discrete-event production-line model, implemented with Python's standard library.

System: preparation -> finite buffer A -> assembly -> finite buffer B -> testing.
A finished job blocks its worker if it cannot move downstream. Customer orders
waiting outside the first station are backlog, not work in process (WIP).
All time measurements inside this module use seconds.
"""
from __future__ import annotations

from collections import deque
from copy import deepcopy
import math

DEFAULTS = {
    "times": [35, 70, 40], "arrival": 72, "buffer": 6, "duration": 60,
    "variation": False, "fixture": False, "parallel": False,
    "pull": False, "limit": 5,
}


def normalize(raw: dict | None = None) -> dict:
    """Bound inputs to the same teaching ranges as the browser controls."""
    if raw is None:
        raw = {}
    if not isinstance(raw, dict):
        raise ValueError("Configuration must be a JSON object.")
    config = deepcopy(DEFAULTS)
    config.update({k: v for k, v in raw.items() if k in DEFAULTS})

    def bound(value, lower, upper, fallback):
        try:
            number = float(value)
        except (ValueError, TypeError, OverflowError):
            return fallback
        return min(upper, max(lower, number)) if math.isfinite(number) else fallback

    values = config["times"] if isinstance(config["times"], list) else DEFAULTS["times"]
    config["times"] = [
        bound(values[i] if i < len(values) else default, 10, 180, default)
        for i, default in enumerate(DEFAULTS["times"])
    ]
    config["arrival"] = bound(config["arrival"], 10, 180, 72)
    config["duration"] = bound(config["duration"], 15, 120, 60)
    # Match JavaScript Math.round for these nonnegative controls.
    config["buffer"] = math.floor(bound(config["buffer"], 0, 20, 6) + 0.5)
    config["limit"] = math.floor(bound(config["limit"], 1, 20, 5) + 0.5)
    for name in ("variation", "fixture", "parallel", "pull"):
        if not isinstance(config[name], bool):
            raise ValueError(f"{name} must be true or false.")
    return config


def random_sample(job_id: int, station: int, salt: int) -> float:
    """Stable samples by job/station, matching the original JavaScript model."""
    mask = 0xFFFFFFFF
    value = (((job_id + 1) * 2654435761) & mask) ^ (((station + 1) * 1597334677) & mask) ^ salt
    value ^= value >> 16
    value = (value * 2246822507) & mask
    value ^= value >> 13
    return (value & mask) / 4294967296


def simulate(raw: dict | None = None) -> dict:
    """Run one empty-start experiment and return metrics plus replay frames."""
    config = normalize(raw)
    horizon = config["duration"] * 60
    times = [seconds * (0.7 if i == 1 and config["fixture"] else 1)
             for i, seconds in enumerate(config["times"])]
    counts = [1, 2 if config["parallel"] else 1, 1]
    stations = [[{"mode": "idle", "job": None, "done": math.inf,
                  "start": 0, "finished": 0} for _ in range(count)] for count in counts]
    queues = [deque(), deque()]
    pending = deque()
    snapshots, departures = [], []
    busy, blocked, queue_area = [0.0] * 3, [0.0] * 3, [0.0] * 2
    wip_area = 0.0
    peak_wip = arrived = completed = admitted = 0
    next_arrival = next_sample = now = 0.0

    def wip():
        return sum(len(q) for q in queues) + sum(
            server["job"] is not None for group in stations for server in group)

    def start(server, job, station):
        server.update(job=job, mode="busy", start=now)
        factor = 1.0
        if config["variation"]:
            factor += 0.2 * (random_sample(job["id"], station, 177)
                             + random_sample(job["id"], station, 977) - 1)
        server["done"] = now + times[station] * factor

    def clear(server):
        server.update(job=None, mode="idle", done=math.inf)

    def blocked_servers(station):
        return sorted((s for s in stations[station] if s["mode"] == "blocked"),
                      key=lambda s: (s["finished"], s["job"]["id"]))

    def pump():
        """Move downstream first; repeat until no immediate transfer is possible."""
        nonlocal completed, admitted, peak_wip
        changed = True
        while changed:
            changed = False
            for server in stations[2]:
                if server["mode"] == "blocked":
                    job = server["job"]
                    completed += 1
                    departures.append({"id": job["id"], "at": now,
                                       "flow": now - job["release"],
                                       "orderLead": now - job["arrival"]})
                    clear(server)
                    changed = True
            for station in (2, 1, 0):
                for server in stations[station]:
                    if server["mode"] != "idle":
                        continue
                    job = None
                    if station == 0:
                        if pending and (not config["pull"] or wip() < config["limit"]):
                            job = pending.popleft()
                            job["release"] = now
                            admitted += 1
                    elif queues[station - 1]:
                        job = queues[station - 1].popleft()
                    else:
                        sources = blocked_servers(station - 1)
                        if sources:
                            job = sources[0]["job"]
                            clear(sources[0])
                    if job is not None:
                        start(server, job, station)
                        changed = True
                if station < 2:
                    for server in blocked_servers(station):
                        if len(queues[station]) < config["buffer"]:
                            queues[station].append(server["job"])
                            clear(server)
                            changed = True
        peak_wip = max(peak_wip, wip())

    def sample():
        snapshots.append({
            "t": now, "wip": wip(), "done": completed, "pending": len(pending),
            "queues": [len(q) for q in queues],
            "stations": [[{"mode": s["mode"],
                           "id": s["job"]["id"] if s["job"] is not None else None,
                           "start": s["start"],
                           "done": s["done"] if math.isfinite(s["done"]) else None}
                          for s in group] for group in stations],
        })

    while now <= horizon:
        # Arrivals at exactly the horizon are excluded; completions are included.
        if next_arrival <= now + 1e-8 and next_arrival < horizon - 1e-8:
            arrived += 1
            pending.append({"id": arrived, "arrival": now})
            next_arrival = arrived * 3600 / config["arrival"]
        for group in stations:
            for server in group:
                if server["mode"] == "busy" and server["done"] <= now + 1e-8:
                    server.update(mode="blocked", finished=now, done=math.inf)
        pump()
        if next_sample <= now + 1e-8 or now == horizon:
            sample()
            next_sample = now + 5
        if now == horizon:
            break
        following = min(horizon, next_sample,
                        next_arrival if next_arrival < horizon - 1e-8 else math.inf,
                        *(s["done"] for group in stations for s in group if s["mode"] == "busy"))
        if following <= now + 1e-9:
            raise RuntimeError("Simulation clock failed to advance.")
        elapsed = following - now
        wip_area += wip() * elapsed
        for i, queue in enumerate(queues):
            queue_area[i] += len(queue) * elapsed
        for i, group in enumerate(stations):
            for server in group:
                if server["mode"] == "busy":
                    busy[i] += elapsed
                elif server["mode"] == "blocked":
                    blocked[i] += elapsed
        now = following

    utilization = [value / (horizon * counts[i]) * 100 for i, value in enumerate(busy)]
    blocked_pct = [value / (horizon * counts[i]) * 100 for i, value in enumerate(blocked)]
    capacities = [3600 * counts[i] / value for i, value in enumerate(times)]
    minimum_capacity = min(capacities)

    def average(key):
        return sum(d[key] for d in departures) / len(departures) if departures else 0

    return {
        "config": config, "times": times, "counts": counts, "horizon": horizon,
        "capacities": capacities,
        "constraints": [i for i, capacity in enumerate(capacities)
                        if abs(capacity - minimum_capacity) < 1e-6],
        "demandLimited": config["arrival"] < minimum_capacity - 1e-6,
        "completed": completed, "arrived": arrived, "admitted": admitted,
        "pending": len(pending), "endWip": wip(),
        "throughput": completed / (horizon / 3600),
        "avgWip": wip_area / horizon, "peakWip": peak_wip,
        "avgQueues": [value / horizon for value in queue_area],
        "utilization": utilization, "blockedPct": blocked_pct,
        "idlePct": [max(0, 100 - value - blocked_pct[i]) for i, value in enumerate(utilization)],
        "avgFlow": average("flow"), "avgLead": average("orderLead"),
        "snapshots": snapshots, "departures": departures,
        "conserved": arrived == completed + wip() + len(pending),
    }


def compare(experiment: dict, baseline: dict) -> dict:
    """Calculate both runs and identify a release limit that reduces output."""
    after = simulate(experiment)
    before = simulate(baseline)
    after["releaseLimited"] = False
    if after["config"]["pull"]:
        unrestricted = simulate({**after["config"], "pull": False})
        after["releaseLimited"] = unrestricted["completed"] > after["completed"]
    return {"experiment": after, "baseline": before}
