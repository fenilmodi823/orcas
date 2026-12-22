from datetime import UTC, datetime, timedelta

import numpy as np

from app.domain.screening import ScreeningConfig, _MinimaTracker, _sample_pairs, screen_catalogue


def test_candidate_radius_covers_half_a_step_of_closing_speed() -> None:
    config = ScreeningConfig(reporting_distance_km=5.0, step_s=10.0, max_relative_speed_km_s=16.0)
    assert config.candidate_radius_km == 85.0


def test_tracker_records_each_local_minimum_once() -> None:
    tracker = _MinimaTracker()
    for step, sep in enumerate([9.0, 5.0, 7.0, 3.0, 4.0]):
        tracker.observe(step, {(0, 1): sep})
    tracker.finish(4)
    assert tracker.minima == [(0, 1, 1), (0, 1, 3)]


def test_tracker_treats_leaving_range_as_rising() -> None:
    tracker = _MinimaTracker()
    tracker.observe(0, {(2, 5): 50.0})
    tracker.observe(1, {(2, 5): 20.0})
    tracker.observe(2, {})  # beyond R now
    assert tracker.minima == [(2, 5, 1)]


def test_tracker_keeps_a_minimum_at_the_end_of_the_window() -> None:
    tracker = _MinimaTracker()
    tracker.observe(0, {(0, 1): 8.0})
    tracker.observe(1, {(0, 1): 6.0})
    tracker.finish(1)
    assert tracker.minima == [(0, 1, 1)]


def test_nothing_to_screen() -> None:
    start = datetime(2026, 1, 1, tzinfo=UTC)
    assert screen_catalogue([], start, start + timedelta(hours=1)) == []


def test_velocity_lower_bound_prunes_slow_distant_pairs_without_dropping_close_passes() -> None:
    # Object 0 at origin; object 1 is slow co-orbital 30 km away (cannot reach 5 km in 5 s);
    # object 2 is fast crossing 50 km away at 12 km/s (can close 60 km in 5 s -> kept);
    # object 3 is slow co-orbital 4 km away (already inside reporting distance -> kept).
    positions = np.array(
        [
            [7000.0, 0.0, 0.0],
            [7030.0, 0.0, 0.0],
            [7050.0, 0.0, 0.0],
            [7004.0, 0.0, 0.0],
        ],
        dtype=np.float64,
    )
    velocities = np.array(
        [
            [0.0, 7.5, 0.0],
            [0.0, 7.52, 0.0],
            [0.0, -4.5, 0.0],
            [0.0, 7.51, 0.0],
        ],
        dtype=np.float64,
    )
    ok = np.array([True, True, True, True])
    pairs = _sample_pairs(
        positions, velocities, ok, radius_km=85.0, reporting_distance_km=5.0, step_s=10.0
    )
    assert (0, 1) not in pairs
    assert (0, 2) in pairs
    assert (0, 3) in pairs
