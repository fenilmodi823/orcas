"""Pure-function tests for source aggregation and snapshot object mapping — no
database needed. See the integration tests in tests/integration/test_snapshot_service.py
for the end-to-end build_snapshot() behavior.
"""

from datetime import UTC, datetime

from app.infra.db.models import ElementSet, SpaceObject
from app.services.snapshot_service import _aggregate_sources, _to_snapshot_object

_SATCAT_KEYS = ("OWNER", "LAUNCH_DATE", "LAUNCH_SITE", "OPS_STATUS_CODE", "RCS")


def _make_space_object(**overrides: object) -> SpaceObject:
    defaults: dict[str, object] = {
        "norad_id": "25544",
        "intl_designator": "1998-067A",
        "name": "ISS (ZARYA)",
        "object_type": "PAYLOAD",
        "is_active": True,
        "country": None,
        "launch_date": None,
        "launch_site": None,
        "ops_status_code": None,
        "rcs": None,
    }
    defaults.update(overrides)
    return SpaceObject(**defaults)


def _make_element_set() -> ElementSet:
    return ElementSet(
        epoch=datetime(2026, 1, 2, tzinfo=UTC),
        mean_motion=15.5,
        eccentricity=0.001,
        inclination=51.6,
        ra_of_asc_node=120.0,
        arg_of_pericenter=45.0,
        mean_anomaly=200.0,
        bstar=0.0001,
        mean_motion_dot=0.0,
        mean_motion_ddot=0.0,
        ephemeris_type=0,
        classification_type="U",
        element_set_no=1,
        rev_at_epoch=100,
        source="celestrak",
        source_format="omm_json",
        source_type="real",
        ingested_at=datetime(2026, 1, 2, tzinfo=UTC),
    )


def test_single_source_is_unchanged() -> None:
    assert _aggregate_sources({"celestrak"}) == "celestrak"


def test_multiple_sources_are_sorted_and_joined() -> None:
    assert _aggregate_sources({"spacetrack-gp", "celestrak"}) == "celestrak+spacetrack-gp"


def test_empty_catalogue_defaults_to_celestrak() -> None:
    assert _aggregate_sources(set()) == "celestrak"


def test_to_snapshot_object_includes_populated_satcat_fields() -> None:
    obj = _make_space_object(
        country="ISS",
        launch_date=datetime(1998, 11, 20, tzinfo=UTC),
        launch_site="TYMSC",
        ops_status_code="+",
        rcs=402.8,
    )
    snap = _to_snapshot_object(obj, _make_element_set())

    assert snap["OWNER"] == "ISS"
    assert snap["LAUNCH_DATE"] == "1998-11-20"
    assert snap["LAUNCH_SITE"] == "TYMSC"
    assert snap["OPS_STATUS_CODE"] == "+"
    assert snap["RCS"] == 402.8


def test_to_snapshot_object_omits_none_satcat_fields() -> None:
    snap = _to_snapshot_object(_make_space_object(), _make_element_set())

    for key in _SATCAT_KEYS:
        assert key not in snap


def test_to_snapshot_object_preserves_zero_rcs() -> None:
    obj = _make_space_object(rcs=0.0)
    snap = _to_snapshot_object(obj, _make_element_set())

    assert "RCS" in snap
    assert snap["RCS"] == 0.0

