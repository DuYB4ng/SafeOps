import { UnitType } from '../../common/enums';
import { GeoPoint, haversineDistanceMeters } from '../../common/utils/geo.util';

export interface SuggestibleUnit {
  id: string;
  name: string;
  type: UnitType;
  latitude: number | null;
  longitude: number | null;
}

export function rankUnitSuggestions<T extends SuggestibleUnit>(
  units: T[],
  incident: GeoPoint,
  priorities: readonly UnitType[],
) {
  const rank = (type: UnitType) => {
    const index = priorities.indexOf(type);
    return index < 0 ? priorities.length : index;
  };
  return units
    .map((unit) => ({
      ...unit,
      distanceMeters:
        unit.latitude === null || unit.longitude === null
          ? null
          : haversineDistanceMeters(incident, {
              latitude: unit.latitude,
              longitude: unit.longitude,
            }),
      recommended: priorities.includes(unit.type),
      groupLabel: priorities.includes(unit.type) ? 'Phù hợp nhất' : 'Đơn vị sẵn sàng khác',
    }))
    .sort(
      (a, b) =>
        rank(a.type) - rank(b.type) ||
        (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity) ||
        a.name.localeCompare(b.name, 'vi') ||
        a.id.localeCompare(b.id),
    );
}
