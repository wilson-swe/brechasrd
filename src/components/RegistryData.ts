import { incidents, filterIncidents } from "../lib/incidents.ts";
import {
  toRegistryIncident,
  type RegistryIncident,
} from "./RegistryModel.ts";

export const publicIncidents: RegistryIncident[] = filterIncidents(incidents, {
  status: "verificado",
}).map(toRegistryIncident);

export const pendingIncidents: RegistryIncident[] = incidents
  .filter((incident) => incident.status !== "verificado")
  .map(toRegistryIncident);
