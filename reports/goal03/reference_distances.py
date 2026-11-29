"""Generate independent WGS84 and topocentric reference values with PROJ."""
from pathlib import Path
import json

from pyproj import Geod, Transformer, proj_version_str

geod = Geod(ellps="WGS84")
routes = {
    "short": [(138.8994, 35.2281), (138.8995, 35.2282)],
    "long": [(138, 35), (140, 36), (142, 37)],
    "curved": [(138.8994, 35.2281), (138.8995, 35.2282), (138.8995, 35.2284), (138.8994, 35.2285)],
    "crossing": [(138.898, 35.227), (138.9, 35.229), (138.898, 35.229), (138.9, 35.227)],
    "antimeridian": [(179.995, 10), (-179.995, 10)],
}
east = geod.fwd(0, 0, 90, 40)[:2]
query = geod.fwd(*east, 0, 10)[:2]
end = geod.fwd(0, 0, 90, 100)[:2]
topocentric = Transformer.from_pipeline(
    f"+proj=pipeline +step +proj=cart +ellps=WGS84 "
    f"+step +proj=topocentric +ellps=WGS84 +lat_0={query[1]} +lon_0={query[0]} +h_0=0"
)
enu = topocentric.transform(*east, 0)
point = lambda coords: {"lat": coords[1], "lng": coords[0]}
result = {
    "reference": f"PROJ {proj_version_str}, WGS84",
    "routes": [{"name": name, "points": [point(p) for p in points],
                "lengthM": sum(geod.inv(*a, *b)[2] for a, b in zip(points, points[1:]))}
               for name, points in routes.items()],
    "projection": {"points": [point((0, 0)), point(end)], "query": point(query),
                   "stationM": geod.inv(0, 0, *east)[2], "deviationM": abs(enu[1])},
}
Path(__file__).with_name("reference_distances.json").write_text(json.dumps(result, indent=2) + "\n")
