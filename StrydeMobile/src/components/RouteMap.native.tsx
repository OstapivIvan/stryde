import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import { View, StyleSheet } from 'react-native';
import MapView, { Polyline, Marker, PROVIDER_DEFAULT, Region } from 'react-native-maps';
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

const DARK_MAP_STYLE = [
  { elementType: 'geometry',            stylers: [{ color: '#0D1B2A' }] },
  { elementType: 'labels.text.stroke',  stylers: [{ color: '#0D1B2A' }] },
  { elementType: 'labels.text.fill',    stylers: [{ color: '#8ECAE6' }] },
  { featureType: 'road',      elementType: 'geometry',        stylers: [{ color: '#1A3A5C' }] },
  { featureType: 'road',      elementType: 'geometry.stroke', stylers: [{ color: '#0D2A40' }] },
  { featureType: 'road.highway', elementType: 'geometry',     stylers: [{ color: '#1F4E79' }] },
  { featureType: 'water',     elementType: 'geometry',        stylers: [{ color: '#0A1628' }] },
  { featureType: 'poi',       elementType: 'geometry',        stylers: [{ color: '#162032' }] },
  { featureType: 'poi.park',  elementType: 'geometry',        stylers: [{ color: '#0F2A1A' }] },
  { featureType: 'transit',   elementType: 'geometry',        stylers: [{ color: '#1A2E40' }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#2B4C6F' }] },
];

function fitCoordinates(coords: LatLng[]) {
  if (coords.length === 0) return { latitude: 50.45, longitude: 30.52, latitudeDelta: 0.05, longitudeDelta: 0.05 };
  if (coords.length === 1) return { ...coords[0], latitudeDelta: 0.012, longitudeDelta: 0.012 };

  const lats = coords.map(c => c.latitude);
  const lons = coords.map(c => c.longitude);
  return {
    latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
    longitude: (Math.min(...lons) + Math.max(...lons)) / 2,
    latitudeDelta: Math.max((Math.max(...lats) - Math.min(...lats)) * 1.4, 0.005),
    longitudeDelta: Math.max((Math.max(...lons) - Math.min(...lons)) * 1.4, 0.005),
  };
}

export const RouteMap = forwardRef<RouteMapHandle, RouteMapProps>(
  function RouteMap({ coordinates, currentPosition, height, style, interactive = false }, ref) {
    const mapRef = useRef<MapView>(null);
    const regionRef = useRef<Region>(
      fitCoordinates(currentPosition ? [...coordinates, currentPosition] : coordinates)
    );

    useImperativeHandle(ref, () => ({
      zoomIn() {
        const r = regionRef.current;
        const next = { ...r, latitudeDelta: r.latitudeDelta / 2, longitudeDelta: r.longitudeDelta / 2 };
        regionRef.current = next;
        mapRef.current?.animateToRegion(next, 250);
      },
      zoomOut() {
        const r = regionRef.current;
        const next = { ...r, latitudeDelta: r.latitudeDelta * 2, longitudeDelta: r.longitudeDelta * 2 };
        regionRef.current = next;
        mapRef.current?.animateToRegion(next, 250);
      },
      centerOn(coord: LatLng) {
        const r = regionRef.current;
        const next = { ...r, latitude: coord.latitude, longitude: coord.longitude };
        regionRef.current = next;
        mapRef.current?.animateToRegion(next, 300);
      },
    }));

    useEffect(() => {
      if (currentPosition) return;
      if (!mapRef.current || coordinates.length < 2) return;
      const t = setTimeout(() => {
        mapRef.current?.fitToCoordinates(coordinates, {
          edgePadding: { top: 40, right: 40, bottom: 40, left: 40 },
          animated: true,
        });
      }, 300);
      return () => clearTimeout(t);
    }, [coordinates, currentPosition]);

    useEffect(() => {
      if (!currentPosition || !mapRef.current) return;
      const r = regionRef.current;
      const next = { ...r, latitude: currentPosition.latitude, longitude: currentPosition.longitude };
      regionRef.current = next;
      mapRef.current.animateToRegion(next, 500);
    }, [currentPosition]);

    const sizeStyle = height !== undefined ? { height } : { flex: 1 };
    const startPoint = coordinates[0];
    const endPoint = coordinates[coordinates.length - 1];

    return (
      <View style={[{ borderRadius: 16, overflow: 'hidden' }, sizeStyle, style]}>
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFillObject}
          provider={PROVIDER_DEFAULT}
          customMapStyle={DARK_MAP_STYLE}
          initialRegion={fitCoordinates(currentPosition ? [...coordinates, currentPosition] : coordinates)}
          onRegionChangeComplete={r => { regionRef.current = r; }}
          scrollEnabled={interactive}
          zoomEnabled={interactive}
          rotateEnabled={false}
          pitchEnabled={false}
          showsUserLocation={false}
          showsMyLocationButton={false}
          showsCompass={false}
          showsScale={false}
          toolbarEnabled={false}
        >
          {coordinates.length >= 2 && (
            <Polyline
              coordinates={coordinates}
              strokeColor="#2B9EC8"
              strokeWidth={4}
              lineCap="round"
              lineJoin="round"
            />
          )}
          {startPoint && (
            <Marker coordinate={startPoint} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
              <View style={[styles.dot, { backgroundColor: '#2FB371' }]} />
            </Marker>
          )}
          {(currentPosition ?? endPoint) && (
            <Marker coordinate={currentPosition ?? endPoint} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={!!currentPosition}>
              <View style={styles.currentDotOuter}>
                <View style={[styles.dot, { backgroundColor: currentPosition ? '#48D4FF' : '#E5523E' }]} />
              </View>
            </Marker>
          )}
        </MapView>
      </View>
    );
  }
);

const styles = StyleSheet.create({
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: '#fff' },
  currentDotOuter: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: 'rgba(43,158,200,0.25)',
    alignItems: 'center', justifyContent: 'center',
  },
});
