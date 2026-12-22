import type { NormalizedField } from '@/domain/models/fields'

/**
 * Etiquetas visibles de los campos normalizados, con tildes.
 *
 * El dominio guarda las etiquetas sin tildes por compatibilidad historica; la
 * interfaz no debe ensenar esa falta de ortografia. Vive en la capa de
 * presentacion para no tocar el contrato de dominio ni la exportacion.
 */
export const FIELD_LABELS_ES: Record<NormalizedField, string> = {
  client: 'Cliente / cadena',
  business_type: 'Tipo de establecimiento',
  location_name: 'Nombre del local',
  address: 'Dirección',
  city: 'Ciudad',
  region: 'Región / Estado / Departamento',
  postal_code: 'Código postal',
  country: 'País',
}

export function fieldLabel(field: NormalizedField): string {
  return FIELD_LABELS_ES[field]
}
