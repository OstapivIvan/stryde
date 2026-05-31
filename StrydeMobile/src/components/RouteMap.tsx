import React, { forwardRef, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS } from '../constants';
import { ViewStyle } from 'react-native';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface RouteMapHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  centerOn: (coord: LatLng) => void;
}

interface RouteMapProps {
  coordinates: LatLng[];
  currentPosition?: LatLng | null;
  height?: number;
  style?: ViewStyle;
  interactive?: boolean;
}

/** Build a self-contained HTML page that renders the route via Leaflet + OSM tiles. */
function buildLeafletHtml(coordinates: LatLng[], interactive: boolean): string {
  const latLngs = JSON.stringify(coordinates.map(c => [c.latitude, c.longitude]));
  const pointerEvents = interactive ? 'auto' : 'none';

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  html,body,#map { width:100%; height:100%; }
  body { pointer-events:${pointerEvents}; }
  .leaflet-control-zoom { display:${interactive ? 'block' : 'none'}; }
</style>
</head>
<body>
<div id="map"></div>
<script>
(function() {
  var coords = ${latLngs};
  if (!coords || coords.length < 2) {
    document.body.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;background:#1a2332;color:#8899aa;font-family:sans-serif;font-size:13px;">No route data</div>';
    return;
  }

  var map = L.map('map', {
    zoomControl: ${interactive},
    scrollWheelZoom: ${interactive},
    dragging: ${interactive},
    doubleClickZoom: ${interactive},
    touchZoom: ${interactive},
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(map);

  var line = L.polyline(coords, {
    color: '#2B9EC8',
    weight: 4,
    opacity: 0.85,
    lineJoin: 'round',
  }).addTo(map);

  map.fitBounds(line.getBounds(), { padding: [24, 24] });

  // Start marker — green circle
  L.circleMarker(coords[0], {
    radius: 7, color: '#fff', weight: 2,
    fillColor: '#2FB371', fillOpacity: 1,
  }).addTo(map);

  // End marker — red circle (only if different from start)
  var last = coords[coords.length - 1];
  if (last[0] !== coords[0][0] || last[1] !== coords[0][1]) {
    L.circleMarker(last, {
      radius: 7, color: '#fff', weight: 2,
      fillColor: '#E5523E', fillOpacity: 1,
    }).addTo(map);
  }
})();
</script>
</body>
</html>`;
}

/**
 * Web implementation: renders a Leaflet + OpenStreetMap tile map inside an iframe.
 * The iframe loads all assets from a CDN via srcDoc — no extra npm packages needed.
 * Native counterpart (RouteMap.native.tsx) uses react-native-maps.
 */
export const RouteMap = forwardRef<RouteMapHandle, RouteMapProps>(
  function RouteMap({ coordinates, height = 220, style, interactive = false }, _ref) {

    const html = useMemo(
      () => buildLeafletHtml(coordinates, interactive),
      [coordinates, interactive],
    );

    if (!coordinates || coordinates.length < 2) {
      return (
        <View style={[styles.placeholder, { height }, style]}>
          <Text style={styles.icon}>🗺</Text>
          <Text style={styles.text}>No route data</Text>
        </View>
      );
    }

    return (
      <View style={[styles.container, { height }, style]}>
        {/* @ts-ignore — srcDoc is valid on web iframes */}
        <iframe
          srcDoc={html}
          style={{
            width: '100%',
            height: '100%',
            border: 'none',
            borderRadius: 16,
            display: 'block',
            pointerEvents: interactive ? 'auto' : 'none',
          } as any}
          sandbox="allow-scripts"
          title="Route map"
        />
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#1a2332',
  },
  placeholder: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  icon: { fontSize: 32 },
  text: { color: COLORS.textMuted, fontSize: 13 },
});
