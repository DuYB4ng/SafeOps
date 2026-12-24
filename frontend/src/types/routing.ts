export type CongestionLevel = 'CLEAR' | 'MODERATE' | 'HEAVY';

export interface RoutingStatus {
  provider: 'TOMTOM';
  enabled: boolean;
}

export interface RoutingDirections {
  provider: 'TOMTOM';
  distanceMeters: number;
  travelTimeSeconds: number;
  noTrafficTravelTimeSeconds: number;
  trafficDelaySeconds: number;
  congestionLevel: CongestionLevel;
  departureTime: string;
  arrivalTime: string;
  coordinates: [number, number][];
}

export interface MapActiveRoute {
  unitId: string;
  unitName: string;
  incidentId: string;
  incidentCode: string;
  directions: RoutingDirections;
}
