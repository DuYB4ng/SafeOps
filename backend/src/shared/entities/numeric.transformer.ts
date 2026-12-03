import type { ValueTransformer } from 'typeorm';

// PostgreSQL returns numeric values as strings, including the coordinates.
export const numericTransformer: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | number | null) => (value === null ? null : Number(value)),
};
