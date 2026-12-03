export type UserRole = 'estudiante' | 'docente' | 'visita';
export type VehicleType = 'auto' | 'moto';
export type ZoneId = 'A' | 'B' | 'C';

const rules: Record<ZoneId, { roles: UserRole[]; types: VehicleType[] }> = {
  A: { roles: ['docente'], types: ['auto'] },
  B: { roles: ['estudiante', 'docente'], types: ['auto', 'moto'] },
  C: { roles: ['estudiante', 'visita'], types: ['auto', 'moto'] }
};

export function normalizePlate(value: string): string {
  return value.toUpperCase().replace(/[\\s-]+/g, '');
}

export function isAllowed(role: UserRole, type: VehicleType, zone: ZoneId): boolean {
  return rules[zone].roles.includes(role) && rules[zone].types.includes(type);
}

export function isValidPlate(plate: string): boolean {
  return /^[A-Z0-9]{3,10}$/.test(plate);
}
