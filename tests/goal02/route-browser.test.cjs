const assert = require('node:assert/strict');
const { test } = require('node:test');
const { launch, openFixture } = require('../goal01/browser.cjs');

test('D14 offline GPX and KML round-trip and reject unsupported geometry', { timeout: 25000 }, async () => {
  const browser = await launch();
  try {
    const fixture = await openFixture(browser);
    const page = await fixture.page();
    const result = await page.evaluate(async () => {
      const { buildRoute, localPlane } = await import('/common/route.mjs');
      const { importRoute, exportRoute } = await import('/common/route-io.mjs');
      const points = [{ lat: 35, lng: 138 }, { lat: 35.0001, lng: 138.0002 }];
      const route = buildRoute(points, localPlane);
      const roundTrips = ['gpx', 'kml'].map(format =>
        importRoute(exportRoute(route, format), format, localPlane).points);
      const invalidInputs = [
        ['gpx', '<!DOCTYPE gpx SYSTEM "https://outside.fixture.invalid/a"><gpx/>'],
        ['gpx', '<gpx><trk><trkseg/><trkseg/></trk></gpx>'],
        ['kml', '<kml><Placemark><Point><coordinates>138,35</coordinates></Point></Placemark></kml>'],
        ['kml', '<kml><LineString><coordinates>138,35,not-a-number 139,36</coordinates></LineString></kml>'],
      ];
      const rejected = invalidInputs.map(([format, xml]) => {
        try { importRoute(xml, format, localPlane); return false; } catch { return true; }
      });
      return { roundTrips, rejected };
    });
    const points = [{ lat: 35, lng: 138 }, { lat: 35.0001, lng: 138.0002 }];
    assert.deepEqual(result.roundTrips, [points, points]);
    assert.deepEqual(result.rejected, [true, true, true, true]);
    assert.deepEqual(fixture.blocked, []);
    assert.deepEqual(fixture.errors, []);
  } finally {
    await browser.close();
  }
});
