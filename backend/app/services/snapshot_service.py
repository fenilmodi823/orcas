"""Static catalogue snapshot — the bundle the frontend boots from with zero
backend calls after the initial fetch. Built and written to disk by a
scheduled worker run, never inside a request handler. See Data-Strategy.md
§3 "Preprocessed" and Architecture.md §2 "Cold load".
"""

import gzip
import json
import logging
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import TypedDict

from sqlalchemy import or_, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.types import OmmRecord
from app.infra.db.models import ElementSet, SpaceObject

logger = logging.getLogger(__name__)

SNAPSHOT_FILENAME = "catalog-snapshot.json.gz"
META_FILENAME = "meta.json"


class _SatcatSnapshotFields(TypedDict, total=False):
    OWNER: str
    LAUNCH_DATE: str
    LAUNCH_SITE: str
    OPS_STATUS_CODE: str
    RCS: float


class SnapshotObject(OmmRecord, _SatcatSnapshotFields):
    """One catalogue entry: the canonical OMM record (fed straight into
    satellite.js json2satrec() on the client, per Data-Strategy.md §9) plus
    the identity/status fields that live on space_object rather than
    element_set. Extra keys are harmless to json2satrec — it reads only the
    fields it recognises.
    """

    OBJECT_TYPE: str | None
    IS_ACTIVE: bool
    SOURCE_TYPE: str
    SOURCE: str


@dataclass(frozen=True)
class SnapshotResult:
    objects: list[SnapshotObject]
    newest_epoch: datetime | None
    source: str
    """Every distinct element_set.source present in this snapshot, sorted
    and '+'-joined (e.g. "celestrak+spacetrack-gp") — never a single
    arbitrary row's source. Per-object provenance also lives on each
    SnapshotObject's SOURCE field; this is the catalogue-wide summary
    (RA14.D3/D5: attribution is a hard requirement, never a courtesy).
    """


def _aggregate_sources(sources: set[str]) -> str:
    """Sorted, '+'-joined distinct sources — never a single arbitrary row's
    source once more than one ingestion path has contributed element sets
    (RA14.D3/D5: attribution is a hard requirement, never a courtesy).
    """
    return "+".join(sorted(sources)) if sources else "celestrak"


def _to_snapshot_object(space_object: SpaceObject, element_set: ElementSet) -> SnapshotObject:
    """Map an ORM (SpaceObject, ElementSet) pair to a compact snapshot dict.

    Optional SATCAT fields are omitted when ``None`` so rows without SATCAT
    backfill add zero bytes to the compressed catalogue bundle.
    """
    obj = SnapshotObject(
        OBJECT_NAME=space_object.name,
        OBJECT_ID=space_object.intl_designator,
        EPOCH=element_set.epoch.isoformat(),
        MEAN_MOTION=element_set.mean_motion,
        ECCENTRICITY=element_set.eccentricity,
        INCLINATION=element_set.inclination,
        RA_OF_ASC_NODE=element_set.ra_of_asc_node,
        ARG_OF_PERICENTER=element_set.arg_of_pericenter,
        MEAN_ANOMALY=element_set.mean_anomaly,
        EPHEMERIS_TYPE=element_set.ephemeris_type,
        CLASSIFICATION_TYPE=element_set.classification_type,
        NORAD_CAT_ID=space_object.norad_id,
        ELEMENT_SET_NO=element_set.element_set_no,
        REV_AT_EPOCH=element_set.rev_at_epoch,
        BSTAR=element_set.bstar,
        MEAN_MOTION_DOT=element_set.mean_motion_dot,
        MEAN_MOTION_DDOT=element_set.mean_motion_ddot,
        OBJECT_TYPE=space_object.object_type,
        IS_ACTIVE=space_object.is_active,
        SOURCE_TYPE=element_set.source_type,
        SOURCE=element_set.source,
    )
    if space_object.country is not None:
        obj["OWNER"] = space_object.country
    if space_object.launch_date is not None:
        obj["LAUNCH_DATE"] = space_object.launch_date.date().isoformat()
    if space_object.launch_site is not None:
        obj["LAUNCH_SITE"] = space_object.launch_site
    if space_object.ops_status_code is not None:
        obj["OPS_STATUS_CODE"] = space_object.ops_status_code
    if space_object.rcs is not None:
        obj["RCS"] = space_object.rcs
    return obj


async def build_snapshot(session: AsyncSession, at: datetime | None = None) -> SnapshotResult:
    """Latest element_set per object, joined to identity.

    With `at` (timezone-aware UTC), the catalogue as it stood at that
    moment — historical replay (Phase 5): each object's newest element set
    whose epoch is at or before `at`, leaving out objects with no history
    yet and objects whose SATCAT decay date had already passed. element_set
    is append-only, so this is exact for anything ingested; history is only
    as deep as ingestion.

    Postgres-only (DISTINCT ON) — consistent with Architecture.md's "why
    PostgreSQL and not SQLite" (this project never targets another engine).
    """
    stmt = (
        select(SpaceObject, ElementSet)
        .join(ElementSet, ElementSet.object_id == SpaceObject.id)
        .ext(distinct_on(ElementSet.object_id))
        .order_by(ElementSet.object_id, ElementSet.epoch.desc())
    )
    if at is not None:
        stmt = stmt.where(ElementSet.epoch <= at).where(
            or_(SpaceObject.decay_date.is_(None), SpaceObject.decay_date > at)
        )
    rows = (await session.execute(stmt)).all()

    objects: list[SnapshotObject] = []
    newest_epoch: datetime | None = None
    sources_seen: set[str] = set()
    for space_object, element_set in rows:
        objects.append(_to_snapshot_object(space_object, element_set))
        if newest_epoch is None or element_set.epoch > newest_epoch:
            newest_epoch = element_set.epoch
        sources_seen.add(element_set.source)

    return SnapshotResult(
        objects=objects, newest_epoch=newest_epoch, source=_aggregate_sources(sources_seen)
    )


def write_snapshot(result: SnapshotResult, snapshot_dir: str) -> None:
    """Writes the gzip JSON bundle plus a small uncompressed meta.json
    sidecar, so /catalog/meta can answer without decompressing the bundle.
    """
    directory = Path(snapshot_dir)
    directory.mkdir(parents=True, exist_ok=True)

    payload = json.dumps(result.objects).encode("utf-8")
    (directory / SNAPSHOT_FILENAME).write_bytes(gzip.compress(payload))

    meta = {
        "object_count": len(result.objects),
        "newest_epoch": result.newest_epoch.isoformat() if result.newest_epoch else None,
        "source": result.source,
        "generated_at": datetime.now(UTC).isoformat(),
    }
    (directory / META_FILENAME).write_text(json.dumps(meta), encoding="utf-8")

    logger.info(
        "snapshot written",
        extra={"object_count": len(result.objects), "path": str(directory)},
    )
