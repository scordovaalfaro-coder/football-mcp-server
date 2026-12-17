/**
 * Schemas Zod de las respuestas CRUDAS de API-Football v3 para la versión 2:
 * detalle de partido (alineaciones y estadísticas) y bajas (/injuries).
 *
 * Se usa z.looseObject (Zod 4) y solo se exigen los campos no-null del contrato
 * para que campos ausentes o nuevos en la API real no fallen con UPSTREAM.
 */
import { z } from "zod";
import { RawFixtureItem } from "./apiFootball.js";

const num = z.number().nullable().optional();
const str = z.string().nullable().optional();

const RawTeamRef = z.looseObject({
  id: z.number(),
  name: z.string(),
});

export const RawLineupPlayerEntry = z.looseObject({
  player: z.looseObject({
    id: num,
    name: z.string(),
    number: num,
    pos: str,
    grid: str,
  }),
});

export const RawLineup = z.looseObject({
  team: RawTeamRef,
  formation: str,
  coach: z.looseObject({ name: str }).nullable().optional(),
  startXI: z.array(RawLineupPlayerEntry).nullable().optional(),
  substitutes: z.array(RawLineupPlayerEntry).nullable().optional(),
});

export const RawStatisticEntry = z.looseObject({
  type: z.string(),
  value: z.union([z.number(), z.string()]).nullable().optional(),
});

export const RawTeamStatistics = z.looseObject({
  team: RawTeamRef,
  statistics: z.array(RawStatisticEntry).nullable().optional(),
});

export const RawFixtureDetailsItem = RawFixtureItem.extend({
  lineups: z.array(RawLineup).nullable().optional(),
  statistics: z.array(RawTeamStatistics).nullable().optional(),
});

export const RawInjuryItem = z.looseObject({
  player: z.looseObject({
    id: z.number(),
    name: z.string(),
    type: str,
    reason: str,
  }),
  team: RawTeamRef,
  fixture: z
    .looseObject({
      id: z.number(),
      date: z.string(),
    })
    .nullable()
    .optional(),
});
