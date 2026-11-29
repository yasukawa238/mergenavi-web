"""Compare v0.6.4 projection lengths with WGS84 geodesic segment lengths."""
import csv
from math import cos, hypot, radians
from pathlib import Path

from geographiclib.geodesic import Geodesic

FIXTURES = {
    "short": [(35.2281, 138.8994), (35.2282, 138.8995)],
    "long": [(35, 138), (36, 140), (37, 142)],
    "curved": [(35.2281, 138.8994), (35.2282, 138.8995), (35.2284, 138.8995), (35.2285, 138.8994)],
    "crossing": [(35.227, 138.898), (35.229, 138.900), (35.229, 138.898), (35.227, 138.900)],
}
RADIUS_M = 6_371_000


def plane_length(a, b, reference_latitude, wrap=False):
    longitude_delta = b[1] - a[1]
    if wrap:
        longitude_delta = (longitude_delta + 540) % 360 - 180
    return RADIUS_M * hypot(radians(longitude_delta) * cos(radians(reference_latitude)), radians(b[0] - a[0]))


def compare(name, points):
    pairs = list(zip(points, points[1:]))
    legacy = [sum(plane_length(a, b, ref[0]) for a, b in pairs) for ref in (points[0], points[-1])]
    candidate = sum(plane_length(a, b, a[0], wrap=True) for a, b in pairs)
    ellipsoid = sum(Geodesic.WGS84.Inverse(*a, *b)["s12"] for a, b in pairs)
    return [name, len(pairs), legacy[0], legacy[1], candidate, ellipsoid, legacy[0] - ellipsoid,
            100 * (legacy[0] - ellipsoid) / ellipsoid, candidate - ellipsoid]


if __name__ == "__main__":
    with Path(__file__).with_name("distance_comparison.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow(["fixture", "segments", "legacy_at_start_m", "legacy_at_end_m", "candidate_m",
                         "wgs84_m", "legacy_start_delta_m", "legacy_start_relative_pct", "candidate_delta_m"])
        for name, points in FIXTURES.items():
            label, segments, *numbers = compare(name, points)
            writer.writerow([label, segments, *(f"{value:.6f}" for value in numbers)])
