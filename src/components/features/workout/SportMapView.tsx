import React, { useEffect, useState, useRef, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import {
  Map,
  Camera,
  UserLocation,
  GeoJSONSource,
  Layer,
  type CameraRef,
} from '@maplibre/maplibre-react-native';
import { Layers, Crosshair, MapPin } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useWorkoutEngineStore } from '@/services/workout/workoutEngineStore';

import type { GpsCoordinate } from '@/services/workout/workoutTypes';

export interface SportMapViewProps {
  gpsTrack?: GpsCoordinate[];
  status?: 'searching' | 'detected';
  height?: number | string;
  showPolyline?: boolean;
  showUserLocation?: boolean;
  showStartFinishMarkers?: boolean;
  fitBoundsOnMount?: boolean;
  onRecenter?: () => void;
  onToggleLayer?: () => void;
}

const MAPTILER_KEY = process.env.EXPO_PUBLIC_MAPTILER_API_KEY || 'm0175FqEJjwNaaZTt7uv';

const MAP_STYLES = {
  standard: `https://api.maptiler.com/maps/streets-v2/style.json?key=${MAPTILER_KEY}`,
  satellite: `https://api.maptiler.com/maps/satellite/style.json?key=${MAPTILER_KEY}`,
};

// Tọa độ trung tâm mặc định tại Việt Nam nếu chưa nhận được GPS (TP. Hồ Chí Minh)
const DEFAULT_CENTER: [number, number] = [106.6823, 10.8223];

function computeTrackBounds(gpsTrack?: GpsCoordinate[]): {
  bounds: [number, number, number, number] | undefined;
  centerCoord: [number, number];
} {
  if (!gpsTrack || gpsTrack.length === 0) {
    return { bounds: undefined, centerCoord: DEFAULT_CENTER };
  }

  let minLng = gpsTrack[0].longitude;
  let maxLng = gpsTrack[0].longitude;
  let minLat = gpsTrack[0].latitude;
  let maxLat = gpsTrack[0].latitude;

  for (let i = 1; i < gpsTrack.length; i++) {
    const pt = gpsTrack[i];
    if (pt.longitude < minLng) minLng = pt.longitude;
    if (pt.longitude > maxLng) maxLng = pt.longitude;
    if (pt.latitude < minLat) minLat = pt.latitude;
    if (pt.latitude > maxLat) maxLat = pt.latitude;
  }

  return {
    bounds: [minLng, minLat, maxLng, maxLat],
    centerCoord: [(minLng + maxLng) / 2, (minLat + maxLat) / 2],
  };
}

function getLatestCoord(gpsTrack?: GpsCoordinate[]): [number, number] | null {
  if (!gpsTrack || gpsTrack.length === 0) return null;
  const lastPoint = gpsTrack[gpsTrack.length - 1];
  return [lastPoint.longitude, lastPoint.latitude];
}

function buildRouteGeoJson(
  gpsTrack: GpsCoordinate[] | undefined,
  showPolyline: boolean,
  showStartFinishMarkers: boolean
): GeoJSON.FeatureCollection | null {
  if (!showPolyline || !gpsTrack || gpsTrack.length < 2) return null;

  const coordinates = gpsTrack.map((pt) => [pt.longitude, pt.latitude]);
  const features: GeoJSON.Feature[] = [
    {
      type: 'Feature',
      properties: { role: 'route' },
      geometry: { type: 'LineString', coordinates },
    },
  ];

  if (showStartFinishMarkers) {
    features.push(
      {
        type: 'Feature',
        properties: { role: 'start' },
        geometry: { type: 'Point', coordinates: coordinates[0] },
      },
      {
        type: 'Feature',
        properties: { role: 'finish' },
        geometry: { type: 'Point', coordinates: coordinates[coordinates.length - 1] },
      }
    );
  }

  return { type: 'FeatureCollection', features };
}

function recenterMapCamera(
  camera: CameraRef | null,
  fitBoundsOnMount: boolean,
  bounds: [number, number, number, number] | undefined,
  latestCoord: [number, number] | null
) {
  if (!camera) return;
  if (bounds && fitBoundsOnMount) {
    camera.fitBounds(bounds, { duration: 800 });
  } else if (latestCoord) {
    camera.flyTo({ center: latestCoord, zoom: 16.5, duration: 800 });
  }
}

function RouteGeoJsonLayers({ routeGeoJson }: { routeGeoJson: GeoJSON.FeatureCollection }) {
  return (
    <GeoJSONSource id="workoutRouteSource" data={routeGeoJson}>
      <Layer
        id="workoutRouteOutline"
        type="line"
        filter={['==', ['get', 'role'], 'route']}
        style={{
          lineColor: '#064E3B',
          lineWidth: 7,
          lineCap: 'round',
          lineJoin: 'round',
          lineOpacity: 0.6,
        }}
      />
      <Layer
        id="workoutRouteLine"
        type="line"
        filter={['==', ['get', 'role'], 'route']}
        style={{
          lineColor: '#10B981',
          lineWidth: 5,
          lineCap: 'round',
          lineJoin: 'round',
          lineOpacity: 1,
        }}
      />
      <Layer
        id="workoutStartPoint"
        type="circle"
        filter={['==', ['get', 'role'], 'start']}
        style={{
          circleRadius: 8,
          circleColor: '#10B981',
          circleStrokeColor: '#FFFFFF',
          circleStrokeWidth: 3,
        }}
      />
      <Layer
        id="workoutFinishPoint"
        type="circle"
        filter={['==', ['get', 'role'], 'finish']}
        style={{
          circleRadius: 8,
          circleColor: '#EF4444',
          circleStrokeColor: '#FFFFFF',
          circleStrokeWidth: 3,
        }}
      />
    </GeoJSONSource>
  );
}

interface MapOverlayControlsProps {
  statusLabel: string;
  pinColor: string;
  layerIconColor: string;
  onRecenter: () => void;
  onToggleLayer: () => void;
}

function MapOverlayControls({
  statusLabel,
  pinColor,
  layerIconColor,
  onRecenter,
  onToggleLayer,
}: MapOverlayControlsProps) {
  return (
    <>
      <View className="absolute top-4 left-4 z-10">
        <View className="flex-row items-center bg-white/95 px-3.5 py-1.5 rounded-full border border-slate-200/90 shadow-sm backdrop-blur-md">
          <MapPin color={pinColor} fill={pinColor} size={14} className="mr-1.5" />
          <Text className="text-slate-800 text-xs font-semibold">{statusLabel}</Text>
        </View>
      </View>

      <View className="absolute top-4 right-4 z-10 flex-col gap-2.5">
        <Pressable
          onPress={onRecenter}
          className="w-10 h-10 rounded-full bg-white/95 border border-slate-200/90 items-center justify-center shadow-md active:bg-slate-100 active:opacity-75"
        >
          <Crosshair color="#10B981" size={20} strokeWidth={2.4} />
        </Pressable>

        <Pressable
          onPress={onToggleLayer}
          className="w-10 h-10 rounded-full bg-white/95 border border-slate-200/90 items-center justify-center shadow-md active:bg-slate-100 active:opacity-75"
        >
          <Layers color={layerIconColor} size={19} strokeWidth={2.2} />
        </Pressable>
      </View>

      <View className="absolute bottom-2 left-3 z-10 pointer-events-none bg-white/70 px-2 py-0.5 rounded-md">
        <Text className="text-[10px] text-slate-600 font-semibold tracking-wider">
          © MapTiler © OpenStreetMap
        </Text>
      </View>
    </>
  );
}

export const SportMapView: React.FC<SportMapViewProps> = ({
  gpsTrack: propsGpsTrack,
  status = 'detected',
  height = 320,
  showPolyline = false,
  showUserLocation = true,
  showStartFinishMarkers = true,
  fitBoundsOnMount = false,
  onRecenter,
  onToggleLayer,
}) => {
  const { t } = useTranslation('workout');
  const cameraRef = useRef<CameraRef>(null);

  const [layerType, setLayerType] = useState<'standard' | 'satellite'>('standard');
  const hasFollowedInitialGpsRef = useRef(false);

  const storeTrack = useWorkoutEngineStore((state) => state.gpsTrack);
  const gpsTrack = propsGpsTrack !== undefined ? propsGpsTrack : storeTrack;
  const gpsStatus: 'searching' | 'detected' = gpsTrack?.length ? 'detected' : status;

  const { bounds, centerCoord } = useMemo(() => computeTrackBounds(gpsTrack), [gpsTrack]);
  const latestCoord = useMemo(() => getLatestCoord(gpsTrack), [gpsTrack]);
  const routeGeoJson = useMemo(
    () => buildRouteGeoJson(gpsTrack, showPolyline, showStartFinishMarkers),
    [gpsTrack, showPolyline, showStartFinishMarkers]
  );

  useEffect(() => {
    if (fitBoundsOnMount && bounds && cameraRef.current) {
      cameraRef.current.fitBounds(bounds, { duration: 800 });
    }
  }, [fitBoundsOnMount, bounds]);

  useEffect(() => {
    const shouldFollowInitial = !fitBoundsOnMount && latestCoord && !hasFollowedInitialGpsRef.current;
    if (shouldFollowInitial && cameraRef.current) {
      cameraRef.current.flyTo({ center: latestCoord, zoom: 16.5, duration: 1000 });
      hasFollowedInitialGpsRef.current = true;
    }
  }, [latestCoord, fitBoundsOnMount]);

  const handleRecenter = () => {
    onRecenter?.();
    recenterMapCamera(cameraRef.current, fitBoundsOnMount, bounds, latestCoord);
  };

  const handleToggleLayer = () => {
    onToggleLayer?.();
    setLayerType((prev) => (prev === 'standard' ? 'satellite' : 'standard'));
  };

  const statusLabel = fitBoundsOnMount
    ? t('map.routeMap')
    : gpsStatus === 'detected'
      ? t('map.gpsDetected')
      : t('map.gpsSearching');
  const pinColor = gpsStatus === 'detected' ? '#10B981' : '#F59E0B';
  const layerIconColor = layerType === 'satellite' ? '#10B981' : '#475569';

  return (
    <View
      className="relative overflow-hidden bg-slate-100"
      style={{ height: height as any, width: '100%' }}
    >
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={MAP_STYLES[layerType]}
        logo={false}
        attribution={false}
      >
        <Camera
          ref={cameraRef}
          initialViewState={{
            center: latestCoord || centerCoord,
            zoom: fitBoundsOnMount ? 14 : 15.5,
            bounds: fitBoundsOnMount ? bounds : undefined,
          }}
          trackUserLocation={showUserLocation ? 'course' : undefined}
        />

        {showUserLocation && <UserLocation animated heading accuracy />}
        {routeGeoJson && <RouteGeoJsonLayers routeGeoJson={routeGeoJson} />}
      </Map>

      <MapOverlayControls
        statusLabel={statusLabel}
        pinColor={pinColor}
        layerIconColor={layerIconColor}
        onRecenter={handleRecenter}
        onToggleLayer={handleToggleLayer}
      />
    </View>
  );
};
